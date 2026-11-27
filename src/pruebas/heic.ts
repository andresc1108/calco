// Prueba 10: importar una foto (posiblemente HEIC) desde Fotos o Archivos.
import { blobACanvas, formatearBytes, liberarCanvas } from './util';

export async function analizarFoto(archivo: File): Promise<{ ok: boolean; detalle: string; imagen?: Blob }> {
  const esHeic = /image\/hei[cf]/i.test(archivo.type) || /\.hei[cf]$/i.test(archivo.name);
  const lineas = [
    `Nombre: ${archivo.name}`,
    `Tipo recibido: ${archivo.type || '(vacío)'}`,
    `Tamaño: ${formatearBytes(archivo.size)}`,
    esHeic
      ? 'Llegó como HEIC (el sistema no la convirtió).'
      : 'Llegó como JPEG/PNG (si era HEIC, el sistema la convirtió solo).',
  ];
  try {
    const canvas = await blobACanvas(archivo, 3000);
    lineas.push(`✔ El navegador pudo leerla: ${canvas.width}×${canvas.height} (reducida a máx. 3000 px)`);
    const imagen = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob falló'))), 'image/jpeg', 0.9),
    );
    lineas.push(`Convertida a JPEG: ${formatearBytes(imagen.size)}`);
    liberarCanvas(canvas);
    return { ok: true, detalle: lineas.join('\n'), imagen };
  } catch (e) {
    lineas.push(`✘ El navegador no pudo leer la imagen (${e instanceof Error ? e.message : String(e)})`);
    if (esHeic) lineas.push('Este navegador no entiende HEIC: haría falta una librería de conversión.');
    return { ok: false, detalle: lineas.join('\n') };
  }
}
