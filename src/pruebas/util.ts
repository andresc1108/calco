// Utilidades compartidas por las pruebas de la Fase 0.

export function formatearBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function medir<T>(fn: () => Promise<T>): Promise<{ valor: T; ms: number }> {
  const inicio = performance.now();
  const valor = await fn();
  return { valor, ms: Math.round(performance.now() - inicio) };
}

export function canvasABlob(canvas: HTMLCanvasElement, tipo = 'image/jpeg', calidad = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo convertir el canvas'))), tipo, calidad);
  });
}

/** Dibuja un Blob de imagen en un canvas nuevo, reduciendo si el lado largo supera `ladoMax`. */
export async function blobACanvas(blob: Blob, ladoMax = 3000): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Libera la memoria de un canvas (importante en iPhone). */
export function liberarCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function esAppInstalada(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function mensajeError(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message}`;
  return String(e);
}

/** Crea una imagen JPEG sencilla con un texto grande, para armar PDFs de prueba. */
export async function imagenConTexto(texto: string, ancho = 1200, alto = 1600, fondo = '#FFFDF8'): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = '#5F6E52';
  ctx.font = `bold ${Math.round(ancho / 8)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, ancho / 2, alto / 2);
  ctx.strokeStyle = '#8A9A7B';
  ctx.lineWidth = 12;
  ctx.strokeRect(40, 40, ancho - 80, alto - 80);
  const blob = await canvasABlob(canvas);
  liberarCanvas(canvas);
  return blob;
}
