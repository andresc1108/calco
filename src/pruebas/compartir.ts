// Prueba 9: Web Share API con archivos.
//
// Importante en iPhone: navigator.share() debe llamarse en el mismo toque del
// usuario, sin esperar trabajos lentos antes. Por eso los archivos se preparan
// ANTES (botón "Preparar") y el botón "Compartir" solo llama a share().
import { pdfDesdeImagenes } from './pdflib';
import { descargar, imagenConTexto } from './util';

export async function prepararArchivos(): Promise<{ pdf: File; imagen: File }> {
  const jpg = await imagenConTexto('Calco ✓');
  const pdfBytes = await pdfDesdeImagenes([jpg]);
  return {
    pdf: new File([pdfBytes as BlobPart], 'Calco prueba.pdf', { type: 'application/pdf' }),
    imagen: new File([jpg], 'Calco prueba.jpg', { type: 'image/jpeg' }),
  };
}

export function puedeCompartir(archivo: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] });
}

/**
 * Abre el menú nativo de compartir. Si no está disponible, descarga el archivo.
 * Devuelve qué pasó: 'compartido', 'cancelado' o 'descargado'.
 */
export function compartirArchivo(archivo: File): Promise<'compartido' | 'cancelado' | 'descargado'> {
  if (!puedeCompartir(archivo)) {
    descargar(archivo, archivo.name);
    return Promise.resolve('descargado');
  }
  // Sin await antes de share(): se conserva el "gesto del usuario".
  return navigator
    .share({ files: [archivo], title: archivo.name })
    .then(() => 'compartido' as const)
    .catch((e: unknown) => {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelado' as const;
      throw e;
    });
}
