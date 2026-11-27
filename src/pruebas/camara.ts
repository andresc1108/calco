// Prueba 1: cámara trasera con getUserMedia.
import { canvasABlob, liberarCanvas } from './util';

export async function abrirCamara(video: HTMLVideoElement): Promise<{ stream: MediaStream; detalle: string }> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Este navegador no permite usar la cámara (¿falta HTTPS?)');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 3840 },
      height: { ideal: 2160 },
    },
  });
  video.srcObject = stream;
  // En iPhone el video necesita playsInline + muted para reproducirse dentro de la página.
  video.playsInline = true;
  video.muted = true;
  await video.play();

  const pista = stream.getVideoTracks()[0];
  const ajustes = pista?.getSettings();
  const detalle = [
    `Cámara: ${pista?.label || 'sin nombre'}`,
    `Modo: ${ajustes?.facingMode ?? 'desconocido'}`,
    `Resolución del video: ${ajustes?.width ?? video.videoWidth}×${ajustes?.height ?? video.videoHeight}`,
  ].join('\n');
  return { stream, detalle };
}

export function cerrarCamara(stream: MediaStream | null, video: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}

/** Toma una foto del cuadro actual del video. */
export async function capturarFoto(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')!.drawImage(video, 0, 0);
  const blob = await canvasABlob(canvas, 'image/jpeg', 0.92);
  liberarCanvas(canvas);
  return blob;
}
