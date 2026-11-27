// Copia a public/pdfjs/ los recursos que PDF.js necesita en tiempo de ejecución
// (fuentes estándar, CMaps, perfiles ICC y decodificadores .wasm), para que
// se sirvan desde la propia app y queden en la caché del service worker.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const origen = join('node_modules', 'pdfjs-dist');
const destino = join('public', 'pdfjs');

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });

for (const carpeta of ['standard_fonts', 'cmaps', 'iccs']) {
  cpSync(join(origen, carpeta), join(destino, carpeta), { recursive: true });
}

// Solo los .wasm de decodificación de imágenes (sin los respaldos JS ni QuickJS,
// que es para formularios con JavaScript y no lo usamos).
mkdirSync(join(destino, 'wasm'), { recursive: true });
for (const archivo of readdirSync(join(origen, 'wasm'))) {
  if (archivo.endsWith('.wasm') && !archivo.startsWith('quickjs')) {
    cpSync(join(origen, 'wasm', archivo), join(destino, 'wasm', archivo));
  }
}

console.log('Recursos de PDF.js copiados a public/pdfjs/');
