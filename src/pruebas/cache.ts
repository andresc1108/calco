// Prueba 11: comprobar que el service worker guardó en caché todo lo necesario
// para funcionar en modo avión.
import { formatearBytes } from './util';

// Archivos que obligatoriamente deben estar en caché (por fragmento del nombre).
const IMPRESCINDIBLES: { nombre: string; patron: RegExp }[] = [
  { nombre: 'Página principal', patron: /index\.html/ },
  { nombre: 'OpenCV', patron: /opencv.*\.js/ },
  { nombre: 'qpdf (wasm)', patron: /qpdf.*\.wasm/ },
  { nombre: 'PDF.js (worker)', patron: /pdf\.worker.*\.mjs/ },
  { nombre: 'PDF.js (fuentes)', patron: /standard_fonts\// },
];

export async function revisarCache(): Promise<{ ok: boolean; detalle: string }> {
  if (!('serviceWorker' in navigator)) return { ok: false, detalle: 'Este navegador no tiene service worker' };
  const lineas: string[] = [];
  const registro = await navigator.serviceWorker.getRegistration();
  lineas.push(`Service worker: ${registro?.active ? 'activo ✔' : 'no activo'}`);
  lineas.push(`Controla esta página: ${navigator.serviceWorker.controller ? 'sí ✔' : 'no (recarga la página)'}`);

  const urls: string[] = [];
  let total = 0;
  for (const nombre of await caches.keys()) {
    const cache = await caches.open(nombre);
    for (const peticion of await cache.keys()) {
      urls.push(peticion.url);
      const respuesta = await cache.match(peticion);
      const largo = Number(respuesta?.headers.get('content-length'));
      total += largo > 0 ? largo : ((await respuesta?.clone().blob())?.size ?? 0);
    }
  }
  lineas.push(`Archivos en caché: ${urls.length} (${formatearBytes(total)})`);

  let ok = Boolean(registro?.active) && urls.length > 0;
  for (const { nombre, patron } of IMPRESCINDIBLES) {
    const esta = urls.some((u) => patron.test(u));
    if (!esta) ok = false;
    lineas.push(`${esta ? '✔' : '✘'} ${nombre}`);
  }
  return { ok, detalle: lineas.join('\n') };
}
