# Fase 0 — Resultados de las pruebas de tecnologías

Página de pruebas: `src/pruebas/` (temporal, se elimina en la Fase 1).
Dirección de prueba: https://andresc1108.github.io/calco/ (cuando se publique).

## Pesos medidos (compilación de producción)

| Archivo | Peso | Comprimido por la red* | Cuándo se carga |
|---|---|---|---|
| App (React + pdf-lib + pantalla) | 675 KB | ~257 KB | Al abrir |
| PDF.js (librería) | 444 KB | ~134 KB | Al ver un PDF |
| PDF.js (worker) | 1,27 MB | ~350 KB (estimado) | Al ver un PDF |
| PDF.js (fuentes, CMaps, wasm) | ~2,9 MB | — | Solo si el PDF los necesita |
| qpdf (JS + wasm) | 1,38 MB | ~470 KB | Al proteger/desbloquear |
| OpenCV.js | 10,4 MB | ~3–4 MB (estimado) | Solo al escanear |
| **Total en caché del service worker** | **16,2 MB (199 archivos)** | | Primera visita |

\* GitHub Pages comprime al enviar; el peso en la caché es el de la primera columna.

## Resultados

Leyenda: ✅ funciona · ❌ falla · ⏳ falta probar

| # | Prueba | Chrome escritorio (Windows) | Safari iPhone | App instalada iPhone | Notas |
|---|---|---|---|---|---|
| 1 | Cámara trasera | ⏳ (sin cámara en esta prueba) | ⏳ | ⏳ | |
| 2 | OpenCV: detectar hoja | ✅ carga en ~0,5–0,7 s, detección ~60–100 ms | ⏳ | ⏳ | Probado con foto sintética |
| 3 | Corrección de perspectiva | ✅ ~80 ms | ⏳ | ⏳ | |
| 4 | pdf-lib: crear y unir | ✅ 2 págs. + 1 pág. = 3 págs. | ⏳ | ⏳ | |
| 5 | PDF.js: miniatura | ✅ ~370 ms | ⏳ | ⏳ | Falta probar con un PDF real de WhatsApp |
| 6 | qpdf: proteger/desbloquear | ✅ qpdf 12.2.0, AES-256 (AESv3) | ⏳ | ⏳ | Contraseña equivocada se detecta bien |
| 7 | IndexedDB (7,6 MB) | ✅ sigue tras recargar | ⏳ | ⏳ | Falta: cerrar y abrir la app en iPhone |
| 8 | persist() / estimate() | ✅ responden (persist = no concedido) | ⏳ | ⏳ | Chrome decide `persist` según uso; normal |
| 9 | Compartir | ➖ el navegador integrado no comparte archivos → descarga | ⏳ | ⏳ | Probar en Chrome normal y en iPhone |
| 10 | Foto HEIC | ⏳ | ⏳ | ⏳ | |
| 11 | Sin internet | ✅ con el servidor apagado: abre y pasan 2–6 | ⏳ | ⏳ | En iPhone: modo avión real |
| — | Aviso "Hay una versión nueva" | ✅ aparece y actualiza al tocar | ⏳ | ⏳ | |

## Hallazgos y ajustes

- **qpdf escribe sus mensajes en la consola** y no permite redirigirlos con las opciones normales. Se resolvió capturando la consola solo mientras se crea cada instancia de qpdf.
- **Workbox** ignora archivos de más de 2 MB por defecto; se subió el límite a 20 MB para que OpenCV quede en caché.
- **PDF.js** necesita fuentes, CMaps y decodificadores `.wasm` propios; se copian desde `node_modules` al compilar (`scripts/copiar-pdfjs.mjs`) para no depender de internet.
- **qpdf-wasm** trae código para Node (`fs`, `path`, `crypto`); Vite avisa al compilar pero no afecta en el navegador.
- **Pendiente para la Fase 1:** cargar pdf-lib bajo demanda para que la app abra más liviana.

## Pendientes en iPhone

(Se completa con los resultados que copies desde el botón "Copiar resultados".)
