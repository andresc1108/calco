// Prueba 8: almacenamiento persistente y espacio usado.
import { formatearBytes } from './util';

export async function revisarAlmacenamiento(): Promise<{ ok: boolean; detalle: string }> {
  if (!navigator.storage) return { ok: false, detalle: 'navigator.storage no existe en este navegador' };
  const lineas: string[] = [];
  let ok = true;

  if (navigator.storage.persist) {
    const concedido = await navigator.storage.persist();
    lineas.push(`persist(): ${concedido ? 'concedido ✔' : 'no concedido (el sistema podría borrar datos)'}`);
  } else {
    ok = false;
    lineas.push('persist(): no disponible');
  }

  if (navigator.storage.persisted) {
    lineas.push(`persisted(): ${await navigator.storage.persisted()}`);
  }

  if (navigator.storage.estimate) {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    lineas.push(`estimate(): usando ${formatearBytes(usage)} de ${formatearBytes(quota)} disponibles`);
  } else {
    ok = false;
    lineas.push('estimate(): no disponible');
  }

  return { ok, detalle: lineas.join('\n') };
}
