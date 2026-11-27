// Una tarjeta por prueba. La lógica pesada vive en los módulos de esta carpeta;
// aquí solo hay botones, estado y vista previa.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Tarjeta, type Resultado } from './Tarjeta';
import { abrirCamara, capturarFoto, cerrarCamara } from './camara';
import {
  cargarOpenCV,
  corregirPerspectiva,
  crearFotoDeMuestra,
  detectarHoja,
  dibujarContorno,
  type Punto,
} from './opencv';
import { contarPaginas, pdfDesdeImagenes, unirPdfs } from './pdflib';
import { ContrasenaRequerida, renderizarMiniatura } from './pdfjs';
import { ContrasenaIncorrecta, desbloquear, mostrarCifrado, proteger, versionQpdf } from './qpdf';
import { borrarPdfGuardado, guardarPdfGrande, verificarPdfGuardado } from './indexeddb';
import { revisarAlmacenamiento } from './almacenamiento';
import { compartirArchivo, prepararArchivos, puedeCompartir } from './compartir';
import { analizarFoto } from './heic';
import { revisarCache } from './cache';
import { blobACanvas, formatearBytes, imagenConTexto, liberarCanvas, medir, mensajeError } from './util';

/** Ejecuta una prueba, marca su estado y devuelve si salió bien. Nunca lanza errores. */
export type Correr = (fn: () => Promise<{ ok: boolean; detalle: string }>) => Promise<boolean>;

export interface PropsPrueba {
  resultado?: Resultado;
  correr: Correr;
  poner: (r: Resultado) => void;
}

export interface Compartido {
  foto: Blob | null;
  setFoto: (b: Blob | null) => void;
  pdf: Uint8Array | null;
  setPdf: (b: Uint8Array | null) => void;
  deteccion: MutableRefObject<{ fuente: HTMLCanvasElement; esquinas: Punto[] } | null>;
}

/** Muestra un Blob de imagen y libera su URL al desmontarse. */
function VistaImagen({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img className="vista" src={url} alt={alt} /> : null;
}

const pdfComoArchivo = (bytes: Uint8Array, nombre: string) =>
  new File([bytes as BlobPart], nombre, { type: 'application/pdf' });

// ───────────────────────── 1. Cámara ─────────────────────────
export function PruebaCamara({ resultado, correr, poner, c }: PropsPrueba & { c: Compartido }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [abierta, setAbierta] = useState(false);

  useEffect(() => () => cerrarCamara(stream.current, video.current), []);

  const abrir = async () => {
    const ok = await correr(async () => {
      setAbierta(true);
      await new Promise((r) => requestAnimationFrame(r)); // esperar a que exista el <video>
      const r = await abrirCamara(video.current!);
      stream.current = r.stream;
      return { ok: true, detalle: r.detalle };
    });
    if (!ok) setAbierta(false);
  };

  const tomar = async () => {
    if (!video.current) return;
    try {
      const foto = await capturarFoto(video.current);
      c.setFoto(foto);
      poner({
        estado: 'ok',
        detalle: `${resultado?.detalle ?? ''}\nFoto tomada: ${formatearBytes(foto.size)} (se usa en las pruebas 2 y 3)`,
      });
    } catch (e) {
      poner({ estado: 'error', detalle: mensajeError(e) });
    }
  };

  const cerrar = () => {
    cerrarCamara(stream.current, video.current);
    stream.current = null;
    setAbierta(false);
  };

  return (
    <Tarjeta
      numero={1}
      titulo="Cámara trasera"
      descripcion="Abre la cámara trasera y toma una foto de una hoja sobre una mesa. Repite la prueba con la app instalada."
      resultado={resultado}
    >
      {abierta && <video ref={video} className="video" playsInline muted autoPlay />}
      <div className="fila">
        {!abierta ? (
          <button className="boton" onClick={abrir}>
            Abrir cámara
          </button>
        ) : (
          <>
            <button className="boton" onClick={tomar}>
              Tomar foto
            </button>
            <button className="boton boton--suave" onClick={cerrar}>
              Cerrar
            </button>
          </>
        )}
      </div>
      {c.foto && <VistaImagen blob={c.foto} alt="Foto tomada" />}
    </Tarjeta>
  );
}

// ───────────────────── 2. OpenCV: bordes ─────────────────────
export function PruebaBordes({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const vista = useRef<HTMLCanvasElement>(null);

  const detectar = (deMuestra: boolean) =>
    correr(async () => {
      const carga = await cargarOpenCV();
      const lineas = [
        `OpenCV listo en ${carga.ms} ms`,
        `Tamaño del archivo: ${formatearBytes(carga.bytesArchivo)}`,
        `Descargado por la red: ${carga.bytesDescargados ? formatearBytes(carga.bytesDescargados) : '0 (vino de la caché)'}`,
      ];
      let fuente: HTMLCanvasElement;
      if (deMuestra || !c.foto) {
        fuente = crearFotoDeMuestra();
        lineas.push('Imagen: foto de muestra sintética');
      } else {
        fuente = await blobACanvas(c.foto, 3000);
        lineas.push(`Imagen: tu foto (${fuente.width}×${fuente.height})`);
      }
      const { valor: esquinas, ms } = await medir(async () => detectarHoja(carga.cv, fuente));
      if (!esquinas) {
        c.deteccion.current = null;
        return { ok: false, detalle: [...lineas, `✘ No se encontró la hoja (${ms} ms)`].join('\n') };
      }
      dibujarContorno(fuente, esquinas, vista.current!);
      c.deteccion.current = { fuente, esquinas };
      lineas.push(`✔ Hoja detectada en ${ms} ms`);
      return { ok: true, detalle: lineas.join('\n') };
    });

  return (
    <Tarjeta
      numero={2}
      titulo="OpenCV: detectar la hoja"
      descripcion="Carga OpenCV (solo la primera vez tarda) y busca los bordes de la hoja. Usa tu foto de la prueba 1 o 10, o una de muestra."
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={() => detectar(false)} disabled={!c.foto}>
          Detectar en mi foto
        </button>
        <button className="boton boton--suave" onClick={() => detectar(true)}>
          Usar foto de muestra
        </button>
      </div>
      <canvas ref={vista} className="vista" />
    </Tarjeta>
  );
}

// ─────────────────── 3. Corrección de perspectiva ───────────────────
export function PruebaPerspectiva({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const [salida, setSalida] = useState<Blob | null>(null);

  const enderezar = () =>
    correr(async () => {
      const d = c.deteccion.current;
      if (!d) return { ok: false, detalle: 'Primero detecta la hoja en la prueba 2.' };
      const { cv } = await cargarOpenCV();
      const { valor: canvas, ms } = await medir(async () => corregirPerspectiva(cv, d.fuente, d.esquinas));
      const blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob falló'))), 'image/jpeg', 0.9),
      );
      const detalle = `✔ Enderezada en ${ms} ms → ${canvas.width}×${canvas.height}`;
      liberarCanvas(canvas);
      setSalida(blob);
      return { ok: true, detalle };
    });

  return (
    <Tarjeta
      numero={3}
      titulo="Corrección de perspectiva"
      descripcion="Endereza la hoja detectada en la prueba 2. Debe verse derecha y sin la mesa alrededor."
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={enderezar}>
          Enderezar
        </button>
      </div>
      {salida && <VistaImagen blob={salida} alt="Hoja enderezada" />}
    </Tarjeta>
  );
}

// ───────────────────────── 4. pdf-lib ─────────────────────────
export function PruebaPdfLib({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const crearYUnir = () =>
    correr(async () => {
      const { valor, ms } = await medir(async () => {
        const a = await pdfDesdeImagenes([await imagenConTexto('Página 1'), await imagenConTexto('Página 2')]);
        const b = await pdfDesdeImagenes([await imagenConTexto('Página 3', 1200, 1600, '#E4E9DD')]);
        const unido = await unirPdfs([a, b]);
        return { a, b, unido };
      });
      const paginasA = await contarPaginas(valor.a);
      const paginasUnido = await contarPaginas(valor.unido);
      c.setPdf(valor.unido);
      const ok = paginasA === 2 && paginasUnido === 3;
      return {
        ok,
        detalle: [
          `${paginasA === 2 ? '✔' : '✘'} PDF desde 2 imágenes: ${paginasA} páginas (${formatearBytes(valor.a.byteLength)})`,
          `${paginasUnido === 3 ? '✔' : '✘'} Unión de 2 PDFs: ${paginasUnido} páginas (${formatearBytes(valor.unido.byteLength)})`,
          `Tiempo total: ${ms} ms`,
        ].join('\n'),
      };
    });

  const ver = () => {
    if (!c.pdf) return;
    const url = URL.createObjectURL(pdfComoArchivo(c.pdf, 'unido.pdf'));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Tarjeta
      numero={4}
      titulo="pdf-lib: crear y unir"
      descripcion="Crea un PDF de 2 páginas desde imágenes y lo une con otro de 1 página. El resultado debe tener 3 páginas."
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={crearYUnir}>
          Crear y unir
        </button>
        <button className="boton boton--suave" onClick={ver} disabled={!c.pdf}>
          Ver PDF
        </button>
      </div>
    </Tarjeta>
  );
}

// ───────────────────────── 5. PDF.js ─────────────────────────
export function PruebaPdfJs({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const lienzo = useRef<HTMLCanvasElement>(null);

  const mostrar = (datos: Uint8Array, origen: string) =>
    correr(async () => {
      try {
        const { valor, ms } = await medir(() => renderizarMiniatura(datos, lienzo.current!, { anchoMax: 260 }));
        return {
          ok: true,
          detalle: `✔ ${origen}: ${valor.paginas} página(s), miniatura en ${ms} ms\nPDF.js ${valor.version}`,
        };
      } catch (e) {
        if (e instanceof ContrasenaRequerida) {
          return { ok: true, detalle: `${origen}: está protegido con contraseña (PDF.js lo detectó bien).` };
        }
        throw e;
      }
    });

  const elegir = async (archivo?: File) => {
    if (!archivo) return;
    await mostrar(new Uint8Array(await archivo.arrayBuffer()), `“${archivo.name}” (${formatearBytes(archivo.size)})`);
  };

  return (
    <Tarjeta
      numero={5}
      titulo="PDF.js: miniatura"
      descripcion="Elige un PDF que te hayan enviado (por ejemplo, guardado desde WhatsApp en Archivos) y debe verse su primera página."
      resultado={resultado}
    >
      <div className="fila">
        <label className="boton">
          Elegir un PDF
          <input
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              void elegir(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button className="boton boton--suave" onClick={() => c.pdf && mostrar(c.pdf, 'PDF de la prueba 4')} disabled={!c.pdf}>
          Usar el de la prueba 4
        </button>
      </div>
      <canvas ref={lienzo} className="vista vista--pdf" />
    </Tarjeta>
  );
}

// ───────────────────────── 6. qpdf ─────────────────────────
const CONTRASENA_PRUEBA = 'calco123';

export function PruebaQpdf({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const [protegido, setProtegido] = useState<File | null>(null);

  const probar = () =>
    correr(async () => {
      const lineas: string[] = [];
      let ok = true;
      const marca = (bien: boolean, texto: string) => {
        if (!bien) ok = false;
        lineas.push(`${bien ? '✔' : '✘'} ${texto}`);
      };
      const lienzo = document.createElement('canvas');
      const abre = async (pdf: Uint8Array, contrasena?: string) => {
        try {
          await renderizarMiniatura(pdf, lienzo, { anchoMax: 100, contrasena });
          return 'abre';
        } catch (e) {
          if (e instanceof ContrasenaRequerida) return 'pide-contrasena';
          throw e;
        }
      };

      const original = c.pdf ?? (await pdfDesdeImagenes([await imagenConTexto('Secreto')]));
      const { valor: version, ms: msCarga } = await medir(versionQpdf);
      lineas.push(`${version} (primera carga ${msCarga} ms)`);

      const { valor: cifrado, ms } = await medir(() => proteger(original, CONTRASENA_PRUEBA));
      marca(true, `Protegido en ${ms} ms (${formatearBytes(cifrado.byteLength)})`);
      const info = await mostrarCifrado(cifrado, CONTRASENA_PRUEBA);
      marca(/AESv3/.test(info), `Cifrado AES-256 (${/AESv3/.test(info) ? 'AESv3' : 'no se encontró AESv3'})`);
      marca((await abre(cifrado)) === 'pide-contrasena', 'Sin contraseña, PDF.js no lo abre');
      marca((await abre(cifrado, CONTRASENA_PRUEBA)) === 'abre', 'Con la contraseña, PDF.js sí lo abre');

      try {
        await desbloquear(cifrado, 'equivocada');
        marca(false, 'Contraseña equivocada debería fallar');
      } catch (e) {
        marca(e instanceof ContrasenaIncorrecta, 'Contraseña equivocada → mensaje amable');
      }

      const libre = await desbloquear(cifrado, CONTRASENA_PRUEBA);
      marca((await abre(libre)) === 'abre', 'Desbloqueado: abre sin contraseña');
      liberarCanvas(lienzo);
      setProtegido(pdfComoArchivo(cifrado, 'Calco protegido.pdf'));
      return { ok, detalle: lineas.join('\n') };
    });

  return (
    <Tarjeta
      numero={6}
      titulo="qpdf: proteger y desbloquear"
      descripcion={
        <>
          Pone la contraseña <b>{CONTRASENA_PRUEBA}</b> (AES-256), comprueba que la pide, y luego la quita. Después
          puedes guardar el PDF protegido en Archivos y ver si te pide la contraseña.
        </>
      }
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={probar}>
          Proteger y desbloquear
        </button>
        <button className="boton boton--suave" onClick={() => protegido && void compartirArchivo(protegido)} disabled={!protegido}>
          Guardar PDF protegido
        </button>
      </div>
    </Tarjeta>
  );
}

// ───────────────────────── 7. IndexedDB ─────────────────────────
export function PruebaIndexedDB({ resultado, correr }: PropsPrueba) {
  const guardar = () =>
    correr(async () => {
      const { valor, ms } = await medir(guardarPdfGrande);
      return {
        ok: true,
        detalle: `Guardado: ${valor.nombre}, ${formatearBytes(valor.tamano)} en ${ms} ms.\nAhora cierra la app por completo, ábrela y toca “Verificar”.`,
      };
    });
  const verificar = () =>
    correr(async () => {
      const a = await verificarPdfGuardado();
      if (!a) return { ok: false, detalle: 'No hay nada guardado. Primero toca “Guardar PDF grande”.' };
      return { ok: true, detalle: `✔ Sigue ahí: ${a.nombre}, ${formatearBytes(a.tamano)}, guardado el ${a.guardadoEn}` };
    });
  const borrar = () =>
    correr(async () => {
      await borrarPdfGuardado();
      return { ok: true, detalle: 'Borrado.' };
    });

  return (
    <Tarjeta
      numero={7}
      titulo="IndexedDB: guardar varios MB"
      descripcion="Guarda un PDF de unos 10 MB en el dispositivo. Cierra la app (deslízala hacia arriba), vuelve a abrirla y verifica."
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={guardar}>
          Guardar PDF grande
        </button>
        <button className="boton boton--suave" onClick={verificar}>
          Verificar
        </button>
        <button className="boton boton--suave" onClick={borrar}>
          Borrar
        </button>
      </div>
    </Tarjeta>
  );
}

// ─────────────────────── 8. Almacenamiento ───────────────────────
export function PruebaAlmacenamiento({ resultado, correr }: PropsPrueba) {
  return (
    <Tarjeta
      numero={8}
      titulo="Almacenamiento persistente"
      descripcion="Pide al sistema que no borre los datos de Calco y muestra cuánto espacio usa."
      resultado={resultado}
    >
      <div className="fila">
        <button className="boton" onClick={() => correr(revisarAlmacenamiento)}>
          Revisar
        </button>
      </div>
    </Tarjeta>
  );
}

// ───────────────────────── 9. Compartir ─────────────────────────
export function PruebaCompartir({ resultado, poner }: PropsPrueba) {
  const [archivos, setArchivos] = useState<{ pdf: File; imagen: File } | null>(null);

  // Preparar no aprueba la prueba: el ✅ solo llega con la confirmación a mano.
  const preparar = async () => {
    try {
      const a = await prepararArchivos();
      setArchivos(a);
      poner({
        estado: 'pendiente',
        detalle: `Archivos listos.\n¿El navegador puede compartir archivos? PDF: ${puedeCompartir(a.pdf) ? 'sí' : 'no (se descargará)'} · Imagen: ${puedeCompartir(a.imagen) ? 'sí' : 'no (se descargará)'}`,
      });
    } catch (e) {
      poner({ estado: 'error', detalle: mensajeError(e) });
    }
  };

  const compartir = (archivo: File) => {
    // Sin trabajo previo: share() se llama directo en el toque.
    compartirArchivo(archivo)
      .then((r) =>
        poner({
          estado: 'pendiente',
          detalle: `${archivo.name}: ${r === 'compartido' ? 'menú abierto y enviado' : r === 'cancelado' ? 'menú abierto y cancelado' : 'descargado'}.\nConfirma abajo si llegó bien a WhatsApp / se guardó en Archivos.`,
        }),
      )
      .catch((e) => poner({ estado: 'error', detalle: mensajeError(e) }));
  };

  return (
    <Tarjeta
      numero={9}
      titulo="Compartir (WhatsApp, Archivos, Fotos)"
      descripcion="Primero “Preparar”. Luego comparte el PDF a WhatsApp y a “Guardar en Archivos”, y la imagen a “Guardar imagen”."
      resultado={resultado}
      confirmar={(ok) =>
        poner({ estado: ok ? 'ok' : 'error', detalle: `${resultado?.detalle ?? ''}\nConfirmado a mano: ${ok ? 'funcionó' : 'no funcionó'}` })
      }
    >
      <div className="fila">
        <button className="boton boton--suave" onClick={preparar}>
          Preparar
        </button>
        <button className="boton" onClick={() => archivos && compartir(archivos.pdf)} disabled={!archivos}>
          Compartir PDF
        </button>
        <button className="boton" onClick={() => archivos && compartir(archivos.imagen)} disabled={!archivos}>
          Compartir imagen
        </button>
      </div>
    </Tarjeta>
  );
}

// ───────────────────────── 10. HEIC ─────────────────────────
export function PruebaHeic({ resultado, correr, c }: PropsPrueba & { c: Compartido }) {
  const elegir = (archivo?: File) => {
    if (!archivo) return;
    void correr(async () => {
      const r = await analizarFoto(archivo);
      if (r.imagen) c.setFoto(r.imagen);
      return { ok: r.ok, detalle: r.ok ? `${r.detalle}\n(Se usa en las pruebas 2 y 3)` : r.detalle };
    });
  };

  return (
    <Tarjeta
      numero={10}
      titulo="Importar foto (HEIC)"
      descripcion="Elige una foto desde Fotos y, aparte, una foto HEIC desde Archivos. Anota qué tipo llegó en cada caso."
      resultado={resultado}
    >
      <div className="fila">
        <label className="boton">
          Elegir foto
          <input
            type="file"
            accept="image/*,.heic,.heif"
            hidden
            onChange={(e) => {
              elegir(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
    </Tarjeta>
  );
}

// ─────────────────────── 11. Modo avión ───────────────────────
export function PruebaModoAvion({ resultado, poner }: PropsPrueba) {
  // Una caché completa es requisito, pero el ✅ solo llega al confirmar en modo avión.
  const revisar = async () => {
    try {
      const r = await revisarCache();
      poner({
        estado: r.ok ? 'pendiente' : 'error',
        detalle: r.ok ? `${r.detalle}\nCaché completa. Ahora prueba en modo avión.` : r.detalle,
      });
    } catch (e) {
      poner({ estado: 'error', detalle: mensajeError(e) });
    }
  };

  return (
    <Tarjeta
      numero={11}
      titulo="Funciona en modo avión"
      descripcion="1) Toca “Revisar caché” con internet. 2) Activa el modo avión, cierra la app y ábrela. 3) Repite las pruebas 2, 4, 5 y 6 y confirma aquí."
      resultado={resultado}
      confirmar={(ok) =>
        poner({
          estado: ok ? 'ok' : 'error',
          detalle: `${resultado?.detalle ?? ''}\nModo avión confirmado a mano: ${ok ? 'funcionó' : 'no funcionó'} (conexión: ${navigator.onLine ? 'en línea' : 'sin conexión'})`,
        })
      }
    >
      <div className="fila">
        <button className="boton" onClick={revisar}>
          Revisar caché
        </button>
      </div>
    </Tarjeta>
  );
}
