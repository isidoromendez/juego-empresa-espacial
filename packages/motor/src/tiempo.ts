/**
 * Tiempo del juego: la fecha del juego es la fecha real + 44 años (decidido,
 * ver docs/decisiones.md). Todo en UTC y en milisegundos desde 1970 (epoch).
 * Funciones puras: el instante real entra por parámetro, nunca se lee un reloj.
 */

export const DESFASE_ANIOS = 44;

/** Instante real → instante del juego (mismo día y hora UTC, 44 años después). */
export function aInstanteJuego(msReal: number): number {
  return moverAnios(msReal, DESFASE_ANIOS);
}

/** Instante del juego → instante real. Inversa de {@link aInstanteJuego}. */
export function aInstanteReal(msJuego: number): number {
  return moverAnios(msJuego, -DESFASE_ANIOS);
}

/**
 * Corre el año calendario UTC conservando mes, día y hora. Como 44 es múltiplo
 * de 4, los 29 de febrero coinciden hasta que el año del juego llega a 2100
 * (año real 2056): 2100 no es bisiesto, y ahí el 29/2 real pasa al 1/3 del juego.
 */
function moverAnios(ms: number, anios: number): number {
  if (!Number.isFinite(ms)) throw new RangeError('El instante debe ser un número finito');
  const f = new Date(ms);
  f.setUTCFullYear(f.getUTCFullYear() + anios);
  return f.getTime();
}

/** Texto ISO (UTC) del instante del juego, por ejemplo `2070-11-30T12:00:00.000Z`. */
export function textoJuego(msReal: number): string {
  return new Date(aInstanteJuego(msReal)).toISOString();
}
