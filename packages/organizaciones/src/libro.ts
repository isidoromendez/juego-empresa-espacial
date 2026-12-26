/**
 * El libro de cuentas: la plata se conserva. Toda transferencia tiene dos puntas, resta de una y suma en la otra, y nadie
 * puede quedar con saldo negativo. Aplicar un conjunto de transferencias es todo o nada. Aplicar dos veces la misma
 * (mismo `id`) es lo mismo que aplicarla una vez. Todo puro: el almacenamiento lo pone el adaptador.
 */
import type { Parte, Transferencia } from '@light-delay/contrato';

export interface Libro {
  readonly saldos: Readonly<Record<string, number>>;
  /** Ids de transferencias ya aplicadas (idempotencia). */
  readonly aplicadas: readonly string[];
}

export const libroVacio = (): Libro => ({ saldos: {}, aplicadas: [] });

export const claveDe = (p: Parte): string => `${p.tipo === 'organizacion' ? 'o' : 'p'}:${p.id}`;

export type ResultadoDeAplicar = { readonly ok: true; readonly libro: Libro } | { readonly ok: false; readonly motivo: string };

/** Aplica una transferencia. Si ya estaba aplicada, devuelve el libro igual. */
export function aplicar(libro: Libro, t: Transferencia): ResultadoDeAplicar {
  if (libro.aplicadas.includes(t.id)) return { ok: true, libro };
  const de = claveDe(t.de);
  const a = claveDe(t.a);
  if (de === a) return { ok: false, motivo: 'La transferencia tiene la misma cuenta en las dos puntas.' };
  const saldoDe = libro.saldos[de] ?? 0;
  if (saldoDe < t.monto) return { ok: false, motivo: `Saldo insuficiente en ${de}: tiene ${saldoDe} y se piden ${t.monto}.` };
  return {
    ok: true,
    libro: { saldos: { ...libro.saldos, [de]: saldoDe - t.monto, [a]: (libro.saldos[a] ?? 0) + t.monto }, aplicadas: [...libro.aplicadas, t.id] },
  };
}

/** Todo o nada: si una no se puede aplicar, no se aplica ninguna. */
export function aplicarTodas(libro: Libro, ts: readonly Transferencia[]): ResultadoDeAplicar {
  let actual = libro;
  for (const t of ts) {
    const r = aplicar(actual, t);
    if (!r.ok) return r;
    actual = r.libro;
  }
  return { ok: true, libro: actual };
}

export const totalDelLibro = (libro: Libro): number => Object.values(libro.saldos).reduce((s, v) => s + v, 0);
