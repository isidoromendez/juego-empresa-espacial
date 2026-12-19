/**
 * Azar con semilla por mundo. El estado es un valor (semilla + contador) que
 * se guarda con el mundo: la misma semilla y el mismo contador dan siempre el
 * mismo número, así cualquier situación se puede reproducir. Sin Math.random.
 */

export interface EstadoAzar {
  readonly semilla: number;
  /** Cantidad de números ya sorteados con esta semilla. */
  readonly contador: number;
}

export function nuevoAzar(semilla: number): EstadoAzar {
  if (!Number.isInteger(semilla)) throw new RangeError('La semilla debe ser un entero');
  return { semilla: semilla >>> 0, contador: 0 };
}

/** Número en [0, 1) para (semilla, contador): SplitMix32, sin estado oculto. */
function sortear(semilla: number, contador: number): number {
  let z = (semilla + Math.imul(contador + 1, 0x9e3779b9)) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  return z / 0x100000000;
}

export interface Sorteo<T> {
  readonly valor: T;
  readonly azar: EstadoAzar;
}

/** Siguiente número en [0, 1) y el estado avanzado. */
export function siguiente(azar: EstadoAzar): Sorteo<number> {
  return { valor: sortear(azar.semilla, azar.contador), azar: { ...azar, contador: azar.contador + 1 } };
}

/** Entero en [min, max] (ambos incluidos). */
export function enteroEntre(azar: EstadoAzar, min: number, max: number): Sorteo<number> {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    throw new RangeError('El rango debe ser de enteros y min <= max');
  }
  const s = siguiente(azar);
  return { valor: min + Math.floor(s.valor * (max - min + 1)), azar: s.azar };
}
