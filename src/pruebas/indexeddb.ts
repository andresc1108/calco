// Prueba 7: IndexedDB guarda un PDF de varios MB y sigue ahí al reabrir la app.
import { openDB } from 'idb';
import { pdfDesdeImagenes } from './pdflib';
import { canvasABlob, liberarCanvas } from './util';

const BD = 'calco-pruebas';
const ALMACEN = 'archivos';
const CLAVE = 'pdf-grande';

interface ArchivoGuardado {
  nombre: string;
  pdf: Blob;
  tamano: number;
  guardadoEn: string;
}

const abrir = () =>
  openDB(BD, 1, {
    upgrade(db) {
      db.createObjectStore(ALMACEN);
    },
  });

/** Imagen de ruido aleatorio: comprime mal a propósito para que el PDF pese varios MB. */
async function imagenDeRuido(lado: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d')!;
  const datos = ctx.createImageData(lado, lado);
  for (let i = 0; i < datos.data.length; i += 4) {
    datos.data[i] = Math.random() * 255;
    datos.data[i + 1] = Math.random() * 255;
    datos.data[i + 2] = Math.random() * 255;
    datos.data[i + 3] = 255;
  }
  ctx.putImageData(datos, 0, 0);
  const blob = await canvasABlob(canvas, 'image/jpeg', 0.9);
  liberarCanvas(canvas);
  return blob;
}

export async function guardarPdfGrande(): Promise<ArchivoGuardado> {
  const imagenes: Blob[] = [];
  // Se generan una por una para no saturar la memoria del iPhone.
  for (let i = 0; i < 3; i++) imagenes.push(await imagenDeRuido(1800));
  const bytes = await pdfDesdeImagenes(imagenes);
  const archivo: ArchivoGuardado = {
    nombre: 'prueba-grande.pdf',
    pdf: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    tamano: bytes.byteLength,
    guardadoEn: new Date().toLocaleString('es'),
  };
  const db = await abrir();
  await db.put(ALMACEN, archivo, CLAVE);
  db.close();
  return archivo;
}

/** Lee el PDF guardado y comprueba que esté completo (tamaño y encabezado %PDF). */
export async function verificarPdfGuardado(): Promise<ArchivoGuardado | null> {
  const db = await abrir();
  const archivo = (await db.get(ALMACEN, CLAVE)) as ArchivoGuardado | undefined;
  db.close();
  if (!archivo) return null;
  const inicio = new Uint8Array(await archivo.pdf.slice(0, 5).arrayBuffer());
  const encabezado = new TextDecoder().decode(inicio);
  if (archivo.pdf.size !== archivo.tamano || encabezado !== '%PDF-') {
    throw new Error(`El archivo guardado está dañado (${archivo.pdf.size} de ${archivo.tamano} bytes)`);
  }
  return archivo;
}

export async function borrarPdfGuardado(): Promise<void> {
  const db = await abrir();
  await db.delete(ALMACEN, CLAVE);
  db.close();
}
