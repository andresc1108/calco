// Pruebas 2 y 3: OpenCV.js cargado bajo demanda, detección de la hoja y
// corrección de perspectiva.
//
// opencv.js (~10 MB, con el .wasm incrustado) NO se empaqueta con el resto de la
// app: Vite lo copia tal cual y aquí lo cargamos con una etiqueta <script> solo
// cuando hace falta.
import opencvUrl from '@techstark/opencv-js/dist/opencv.js?url';

// OpenCV no trae tipos útiles para este uso; trabajamos con `any` de forma acotada.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CV = any;

export type Punto = { x: number; y: number };

let promesaCV: Promise<{ cv: CV }> | null = null;

export interface InfoCarga {
  cv: CV;
  ms: number;
  bytesDescargados: number;
  bytesArchivo: number;
}

export async function cargarOpenCV(): Promise<InfoCarga> {
  const inicio = performance.now();
  if (!promesaCV) {
    promesaCV = new Promise<{ cv: CV }>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = opencvUrl;
      script.async = true;
      script.onerror = () => {
        promesaCV = null;
        reject(new Error('No se pudo descargar opencv.js'));
      };
      script.onload = async () => {
        const w = window as unknown as { cv: CV };
        let cv = w.cv;
        // Según la versión, `cv` es una promesa o un módulo que avisa con onRuntimeInitialized.
        // Se resuelve envuelto en un objeto para evitar que el módulo se trate como promesa.
        if (cv instanceof Promise) cv = await cv;
        if (cv.Mat) return resolve({ cv });
        cv.onRuntimeInitialized = () => resolve({ cv });
      };
      document.head.appendChild(script);
    });
  }
  const { cv } = await promesaCV;
  const ms = Math.round(performance.now() - inicio);
  const entrada = performance
    .getEntriesByType('resource')
    .find((e) => e.name.includes(opencvUrl.split('/').pop()!)) as PerformanceResourceTiming | undefined;
  return {
    cv,
    ms,
    bytesDescargados: entrada?.transferSize ?? 0,
    bytesArchivo: entrada?.decodedBodySize ?? 0,
  };
}

/** Ordena 4 puntos como: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda. */
export function ordenarEsquinas(p: Punto[]): Punto[] {
  const porSuma = [...p].sort((a, b) => a.x + a.y - (b.x + b.y));
  const porResta = [...p].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [porSuma[0]!, porResta[0]!, porSuma[3]!, porResta[3]!];
}

/**
 * Busca el cuadrilátero más grande de la imagen (la hoja). Trabaja sobre una copia
 * reducida a ~800 px para ser rápido, y devuelve las esquinas en la escala original.
 */
export function detectarHoja(cv: CV, fuente: HTMLCanvasElement): Punto[] | null {
  const escala = Math.min(1, 800 / Math.max(fuente.width, fuente.height));
  const mats: CV[] = [];
  const nuevo = () => {
    const m = new cv.Mat();
    mats.push(m);
    return m;
  };
  try {
    const src = cv.imread(fuente);
    mats.push(src);
    const peq = nuevo();
    cv.resize(src, peq, new cv.Size(0, 0), escala, escala, cv.INTER_AREA);
    const gris = nuevo();
    cv.cvtColor(peq, gris, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gris, gris, new cv.Size(5, 5), 0);
    const bordes = nuevo();
    cv.Canny(gris, bordes, 50, 150);
    const nucleo = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
    mats.push(nucleo);
    cv.morphologyEx(bordes, bordes, cv.MORPH_CLOSE, nucleo);

    const contornos = new cv.MatVector();
    const jerarquia = nuevo();
    cv.findContours(bordes, contornos, jerarquia, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    const areaMinima = peq.rows * peq.cols * 0.15;
    let mejor: Punto[] | null = null;
    let mejorArea = 0;
    for (let i = 0; i < contornos.size(); i++) {
      const c = contornos.get(i);
      const area = cv.contourArea(c);
      if (area > areaMinima && area > mejorArea) {
        const aprox = new cv.Mat();
        cv.approxPolyDP(c, aprox, 0.02 * cv.arcLength(c, true), true);
        if (aprox.rows === 4 && cv.isContourConvex(aprox)) {
          mejorArea = area;
          mejor = [];
          for (let j = 0; j < 4; j++) {
            mejor.push({ x: aprox.data32S[j * 2] / escala, y: aprox.data32S[j * 2 + 1] / escala });
          }
        }
        aprox.delete();
      }
      c.delete();
    }
    contornos.delete();
    return mejor ? ordenarEsquinas(mejor) : null;
  } finally {
    mats.forEach((m) => m.delete());
  }
}

const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

/** Endereza la hoja a partir de sus 4 esquinas y devuelve un canvas nuevo. */
export function corregirPerspectiva(cv: CV, fuente: HTMLCanvasElement, esquinas: Punto[]): HTMLCanvasElement {
  const [ai, ad, bd, bi] = ordenarEsquinas(esquinas) as [Punto, Punto, Punto, Punto];
  const ancho = Math.round(Math.max(distancia(ai, ad), distancia(bi, bd)));
  const alto = Math.round(Math.max(distancia(ai, bi), distancia(ad, bd)));

  const src = cv.imread(fuente);
  const origen = cv.matFromArray(4, 1, cv.CV_32FC2, [ai.x, ai.y, ad.x, ad.y, bd.x, bd.y, bi.x, bi.y]);
  const destino = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, ancho, 0, ancho, alto, 0, alto]);
  const matriz = cv.getPerspectiveTransform(origen, destino);
  const salida = new cv.Mat();
  try {
    cv.warpPerspective(src, salida, matriz, new cv.Size(ancho, alto), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    const canvas = document.createElement('canvas');
    cv.imshow(canvas, salida);
    return canvas;
  } finally {
    [src, origen, destino, matriz, salida].forEach((m) => m.delete());
  }
}

/** Dibuja la imagen con el contorno detectado encima, en un canvas de vista previa. */
export function dibujarContorno(fuente: HTMLCanvasElement, esquinas: Punto[], destino: HTMLCanvasElement): void {
  const escala = Math.min(1, 600 / Math.max(fuente.width, fuente.height));
  destino.width = Math.round(fuente.width * escala);
  destino.height = Math.round(fuente.height * escala);
  const ctx = destino.getContext('2d')!;
  ctx.drawImage(fuente, 0, 0, destino.width, destino.height);
  ctx.strokeStyle = '#8A9A7B';
  ctx.fillStyle = 'rgba(138, 154, 123, 0.18)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  esquinas.forEach((p, i) => (i ? ctx.lineTo(p.x * escala, p.y * escala) : ctx.moveTo(p.x * escala, p.y * escala)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Crea una "foto" sintética: una hoja blanca torcida sobre una mesa oscura.
 * Sirve para probar en el computador sin cámara.
 */
export function crearFotoDeMuestra(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;
  const fondo = ctx.createLinearGradient(0, 0, 1600, 1200);
  fondo.addColorStop(0, '#6b4f3a');
  fondo.addColorStop(1, '#3e2c20');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, 1600, 1200);

  const hoja: Punto[] = [
    { x: 430, y: 130 },
    { x: 1210, y: 210 },
    { x: 1290, y: 1080 },
    { x: 330, y: 1010 },
  ];
  ctx.fillStyle = '#f4f2ec';
  ctx.beginPath();
  hoja.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();

  // Renglones de "texto" interpolados dentro de la hoja.
  const [ai, ad, bd, bi] = hoja as [Punto, Punto, Punto, Punto];
  const mezcla = (a: Punto, b: Punto, t: number): Punto => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 6;
  for (let i = 0; i < 14; i++) {
    const t = 0.12 + i * 0.055;
    const izq = mezcla(ai, bi, t);
    const der = mezcla(ad, bd, t);
    const fin = i % 4 === 3 ? 0.55 : 0.88;
    const a = mezcla(izq, der, 0.1);
    const b = mezcla(izq, der, fin);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  return canvas;
}
