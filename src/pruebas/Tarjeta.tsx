import type { ReactNode } from 'react';

export type Estado = 'pendiente' | 'corriendo' | 'ok' | 'error';
export interface Resultado {
  estado: Estado;
  detalle: string;
}

const ICONO: Record<Estado, string> = { pendiente: '○', corriendo: '…', ok: '✅', error: '❌' };

interface Props {
  numero: number;
  titulo: string;
  descripcion: ReactNode;
  resultado?: Resultado;
  /** Si se pasa, muestra botones para que la persona confirme a mano si funcionó. */
  confirmar?: (ok: boolean) => void;
  children?: ReactNode;
}

export function Tarjeta({ numero, titulo, descripcion, resultado, confirmar, children }: Props) {
  const estado = resultado?.estado ?? 'pendiente';
  return (
    <section className={`tarjeta tarjeta--${estado}`}>
      <header className="tarjeta__cabecera">
        <span className="tarjeta__numero">{numero}</span>
        <h2 className="tarjeta__titulo">{titulo}</h2>
        <span className="tarjeta__estado" aria-label={estado}>
          {ICONO[estado]}
        </span>
      </header>
      <p className="tarjeta__descripcion">{descripcion}</p>
      {children && <div className="tarjeta__contenido">{children}</div>}
      {confirmar && (
        <div className="fila">
          <button className="boton boton--suave" onClick={() => confirmar(true)}>
            Funcionó ✅
          </button>
          <button className="boton boton--suave" onClick={() => confirmar(false)}>
            No funcionó ❌
          </button>
        </div>
      )}
      {resultado?.detalle && <pre className="tarjeta__detalle">{resultado.detalle}</pre>}
    </section>
  );
}
