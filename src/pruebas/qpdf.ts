// Prueba 6: qpdf (WebAssembly) pone y quita contraseña AES-256.
// Se crea una instancia nueva de qpdf por operación: así no queda estado
// guardado entre llamadas y la memoria se libera al terminar.
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';

interface InstanciaQpdf {
  callMain: (args: string[]) => number;
  FS: {
    writeFile: (ruta: string, datos: Uint8Array) => void;
    readFile: (ruta: string) => Uint8Array;
  };
}

type CrearModulo = (opciones: Record<string, unknown>) => Promise<InstanciaQpdf>;

export class ContrasenaIncorrecta extends Error {
  constructor() {
    super('La contraseña no es correcta');
    this.name = 'ContrasenaIncorrecta';
  }
}

async function ejecutar(
  args: string[],
  entrada?: Uint8Array,
): Promise<{ codigo: number; salida: Uint8Array | null; texto: string }> {
  const { default: crearModulo } = (await import('@neslinesli93/qpdf-wasm')) as unknown as { default: CrearModulo };
  // Esta compilación de qpdf escribe su salida con console.log/console.error, que
  // "amarra" al crearse el módulo. Para leer esa salida (versión, errores como
  // "invalid password"), cambiamos la consola mientras se crea el módulo y la
  // restauramos enseguida. Cada operación usa un módulo nuevo, así que es seguro.
  const lineas: string[] = [];
  const { log, error } = console;
  const capturar = (...partes: unknown[]) => lineas.push(partes.map(String).join(' '));
  console.log = capturar;
  console.error = capturar;
  let qpdf: InstanciaQpdf;
  try {
    qpdf = await crearModulo({ locateFile: () => wasmUrl, noInitialRun: true });
  } finally {
    console.log = log;
    console.error = error;
  }
  if (entrada) qpdf.FS.writeFile('/entrada.pdf', entrada);
  let codigo: number;
  try {
    codigo = qpdf.callMain(args);
  } catch (e) {
    // Emscripten lanza ExitStatus cuando el programa termina con exit()
    const status = (e as { status?: number }).status;
    if (typeof status !== 'number') throw e;
    codigo = status;
  }
  let salida: Uint8Array | null = null;
  try {
    salida = qpdf.FS.readFile('/salida.pdf');
  } catch {
    salida = null;
  }
  return { codigo, salida, texto: lineas.join('\n') };
}

export async function versionQpdf(): Promise<string> {
  const { texto } = await ejecutar(['--version']);
  return texto.split('\n')[0] ?? 'desconocida';
}

/** Cifra el PDF con AES-256. La misma contraseña sirve para abrir y para permisos. */
export async function proteger(pdf: Uint8Array, contrasena: string): Promise<Uint8Array> {
  const r = await ejecutar(
    [
      '--encrypt',
      `--user-password=${contrasena}`,
      `--owner-password=${contrasena}`,
      '--bits=256',
      '--',
      '/entrada.pdf',
      '/salida.pdf',
    ],
    pdf,
  );
  // qpdf: 0 = bien, 3 = bien con advertencias, 2 = error
  if ((r.codigo !== 0 && r.codigo !== 3) || !r.salida) throw new Error(`qpdf falló (${r.codigo}): ${r.texto}`);
  return r.salida;
}

/** Quita la contraseña sabiéndola. */
export async function desbloquear(pdf: Uint8Array, contrasena: string): Promise<Uint8Array> {
  const r = await ejecutar([`--password=${contrasena}`, '--decrypt', '/entrada.pdf', '/salida.pdf'], pdf);
  if (/invalid password/i.test(r.texto)) throw new ContrasenaIncorrecta();
  if ((r.codigo !== 0 && r.codigo !== 3) || !r.salida) throw new Error(`qpdf falló (${r.codigo}): ${r.texto}`);
  return r.salida;
}

/** Devuelve el resumen de cifrado que reporta qpdf (para confirmar AES-256). */
export async function mostrarCifrado(pdf: Uint8Array, contrasena: string): Promise<string> {
  const r = await ejecutar([`--password=${contrasena}`, '--show-encryption', '/entrada.pdf'], pdf);
  return r.texto;
}
