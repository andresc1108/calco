// Página de pruebas de la Fase 0. Es temporal: se elimina en la Fase 1.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Resultado } from './Tarjeta';
import {
  PruebaAlmacenamiento,
  PruebaBordes,
  PruebaCamara,
  PruebaCompartir,
  PruebaHeic,
  PruebaIndexedDB,
  PruebaModoAvion,
  PruebaPdfJs,
  PruebaPdfLib,
  PruebaPerspectiva,
  PruebaQpdf,
  type Compartido,
  type PropsPrueba,
} from './tarjetas';
import { esAppInstalada, mensajeError } from './util';

const PRUEBAS = [
  ['camara', 'Cámara trasera'],
  ['bordes', 'OpenCV: detectar la hoja'],
  ['perspectiva', 'Corrección de perspectiva'],
  ['pdflib', 'pdf-lib: crear y unir'],
  ['pdfjs', 'PDF.js: miniatura'],
  ['qpdf', 'qpdf: proteger y desbloquear'],
  ['indexeddb', 'IndexedDB: guardar varios MB'],
  ['almacenamiento', 'Almacenamiento persistente'],
  ['compartir', 'Compartir'],
  ['heic', 'Importar foto (HEIC)'],
  ['avion', 'Funciona en modo avión'],
] as const;
type IdPrueba = (typeof PRUEBAS)[number][0];

// Los resultados se guardan para que no se pierdan al cerrar y abrir la app
// (por ejemplo, en la prueba de modo avión).
const CLAVE_RESULTADOS = 'calco-pruebas-resultados';
const ICONO = { pendiente: '○', corriendo: '…', ok: '✅', error: '❌' } as const;

function cargarResultados(): Partial<Record<IdPrueba, Resultado>> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_RESULTADOS) ?? '{}');
  } catch {
    return {};
  }
}

function useEnLinea() {
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const actualizar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);
  return enLinea;
}

export function PaginaPruebas() {
  const [resultados, setResultados] = useState(cargarResultados);
  const [foto, setFoto] = useState<Blob | null>(null);
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const deteccion = useRef<Compartido['deteccion']['current']>(null);
  const [copiado, setCopiado] = useState(false);
  const enLinea = useEnLinea();
  const instalada = esAppInstalada();

  const {
    needRefresh: [hayActualizacion],
    offlineReady: [listaSinInternet, setListaSinInternet],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    // Los resultados "corriendo" no se guardan: si se cerró a mitad, quedan pendientes.
    const guardables = Object.fromEntries(Object.entries(resultados).filter(([, r]) => r?.estado !== 'corriendo'));
    localStorage.setItem(CLAVE_RESULTADOS, JSON.stringify(guardables));
  }, [resultados]);

  const poner = useCallback((id: IdPrueba, r: Resultado) => setResultados((prev) => ({ ...prev, [id]: r })), []);

  const props = (id: IdPrueba): PropsPrueba => ({
    resultado: resultados[id],
    poner: (r) => poner(id, r),
    correr: async (fn) => {
      poner(id, { estado: 'corriendo', detalle: 'Probando…' });
      try {
        const { ok, detalle } = await fn();
        poner(id, { estado: ok ? 'ok' : 'error', detalle });
        return ok;
      } catch (e) {
        console.error(e);
        poner(id, { estado: 'error', detalle: mensajeError(e) });
        return false;
      }
    },
  });

  const c: Compartido = { foto, setFoto, pdf, setPdf, deteccion };

  const textoResultados = () =>
    [
      'Calco · Fase 0 — resultados',
      `Fecha: ${new Date().toLocaleString('es')}`,
      `Versión de la página: ${__VERSION_PRUEBAS__}`,
      `Navegador: ${navigator.userAgent}`,
      `Modo: ${instalada ? 'app instalada' : 'navegador'}`,
      `Conexión: ${enLinea ? 'en línea' : 'sin conexión'}`,
      '',
      ...PRUEBAS.map(([id, nombre], i) => {
        const r = resultados[id];
        const cabecera = `${i + 1}. ${nombre}: ${ICONO[r?.estado ?? 'pendiente']}`;
        return r?.detalle ? `${cabecera}\n   ${r.detalle.replace(/\n/g, '\n   ')}` : cabecera;
      }),
    ].join('\n');

  const copiar = async () => {
    const texto = textoResultados();
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Respaldo para navegadores que no permiten el portapapeles moderno
      const area = document.createElement('textarea');
      area.value = texto;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const borrarResultados = () => {
    if (window.confirm('¿Borrar todos los resultados anotados?')) setResultados({});
  };

  return (
    <div className="pagina">
      {hayActualizacion && (
        <div className="aviso" role="status">
          <span>Hay una versión nueva</span>
          <button className="boton" onClick={() => updateServiceWorker(true)}>
            Actualizar
          </button>
        </div>
      )}
      {listaSinInternet && (
        <div className="aviso aviso--suave" role="status">
          <span>Lista para usarse sin internet</span>
          <button className="boton boton--suave" onClick={() => setListaSinInternet(false)}>
            Entendido
          </button>
        </div>
      )}

      <header className="encabezado">
        <h1>Calco</h1>
        <p className="subtitulo">Pruebas de la Fase 0</p>
        <ul className="entorno">
          <li>{instalada ? 'App instalada' : 'En el navegador'}</li>
          <li className={enLinea ? '' : 'entorno--alerta'}>{enLinea ? 'En línea' : 'Sin conexión'}</li>
          <li>Versión {__VERSION_PRUEBAS__}</li>
        </ul>
      </header>

      <main className="lista">
        <PruebaCamara {...props('camara')} c={c} />
        <PruebaBordes {...props('bordes')} c={c} />
        <PruebaPerspectiva {...props('perspectiva')} c={c} />
        <PruebaPdfLib {...props('pdflib')} c={c} />
        <PruebaPdfJs {...props('pdfjs')} c={c} />
        <PruebaQpdf {...props('qpdf')} c={c} />
        <PruebaIndexedDB {...props('indexeddb')} />
        <PruebaAlmacenamiento {...props('almacenamiento')} />
        <PruebaCompartir {...props('compartir')} />
        <PruebaHeic {...props('heic')} c={c} />
        <PruebaModoAvion {...props('avion')} />
      </main>

      <footer className="pie">
        <button className="boton" onClick={copiar}>
          {copiado ? 'Copiado ✓' : 'Copiar resultados'}
        </button>
        <button className="boton boton--suave" onClick={borrarResultados}>
          Borrar resultados
        </button>
      </footer>
    </div>
  );
}
