// Prueba 5: PDF.js muestra la miniatura de un PDF.
// Se importa bajo demanda para que la página cargue rápido.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const BASE = import.meta.env.BASE_URL; // "/calco/"

async function pdfjs() {
  const lib = await import('pdfjs-dist');
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  return lib;
}

export class ContrasenaRequerida extends Error {
  constructor() {
    super('El PDF está protegido con contraseña');
    this.name = 'ContrasenaRequerida';
  }
}

/**
 * Dibuja la primera página en `canvas` con un ancho máximo dado.
 * Devuelve el número total de páginas.
 */
export async function renderizarMiniatura(
  datos: Uint8Array,
  canvas: HTMLCanvasElement,
  opciones: { anchoMax?: number; contrasena?: string } = {},
): Promise<{ paginas: number; version: string }> {
  const lib = await pdfjs();
  const tarea = lib.getDocument({
    data: datos.slice(), // PDF.js se queda con el buffer; le pasamos una copia
    password: opciones.contrasena,
    standardFontDataUrl: `${BASE}pdfjs/standard_fonts/`,
    cMapUrl: `${BASE}pdfjs/cmaps/`,
    cMapPacked: true,
    iccUrl: `${BASE}pdfjs/iccs/`,
    wasmUrl: `${BASE}pdfjs/wasm/`,
  });
  try {
    const doc = await tarea.promise;
    const pagina = await doc.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const escala = (opciones.anchoMax ?? 300) / base.width;
    const viewport = pagina.getViewport({ scale: escala * Math.min(window.devicePixelRatio || 1, 2) });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(base.width * escala)}px`;
    await pagina.render({ canvas, viewport }).promise;
    return { paginas: doc.numPages, version: lib.version };
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') throw new ContrasenaRequerida();
    throw e;
  } finally {
    await tarea.destroy(); // libera el documento y la memoria del worker
  }
}
