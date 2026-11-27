// Prueba 4: pdf-lib crea un PDF desde imágenes y une dos PDFs.
import { PDFDocument } from 'pdf-lib';

// Tamaño Carta en puntos PDF (1 pt = 1/72 pulgada).
const CARTA = { ancho: 612, alto: 792 };

/** Crea un PDF con una imagen JPEG por página, centrada y ajustada a hoja Carta. */
export async function pdfDesdeImagenes(imagenes: Blob[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const imagen of imagenes) {
    const jpg = await pdf.embedJpg(await imagen.arrayBuffer());
    const escala = Math.min(CARTA.ancho / jpg.width, CARTA.alto / jpg.height);
    const w = jpg.width * escala;
    const h = jpg.height * escala;
    const pagina = pdf.addPage([CARTA.ancho, CARTA.alto]);
    pagina.drawImage(jpg, { x: (CARTA.ancho - w) / 2, y: (CARTA.alto - h) / 2, width: w, height: h });
  }
  return pdf.save();
}

/** Une varios PDFs en uno, en el orden recibido. */
export async function unirPdfs(pdfs: Uint8Array[]): Promise<Uint8Array> {
  const resultado = await PDFDocument.create();
  for (const bytes of pdfs) {
    const doc = await PDFDocument.load(bytes);
    const paginas = await resultado.copyPages(doc, doc.getPageIndices());
    paginas.forEach((p) => resultado.addPage(p));
  }
  return resultado.save();
}

export async function contarPaginas(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}
