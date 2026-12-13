/**
 * Fecha del juego para mostrar en la PWA. La fecha del juego es la real + 44 años
 * (decidido; ver docs/decisiones.md). El motor tiene su propia copia de la regla
 * (`packages/motor/src/tiempo.ts`); un test de `functions` verifica que coincidan.
 */
export const DESFASE_ANIOS_JUEGO = 44;

/** Instante real → instante del juego (mismo día y hora UTC, 44 años después). */
export function aInstanteJuegoVista(msReal: number): number {
  if (!Number.isFinite(msReal)) throw new RangeError('El instante debe ser un número finito');
  const f = new Date(msReal);
  f.setUTCFullYear(f.getUTCFullYear() + DESFASE_ANIOS_JUEGO);
  return f.getTime();
}

/** Por ejemplo `12/12/2070 22:00 UTC`. */
export function textoFechaJuego(msReal: number): string {
  const f = new Date(aInstanteJuegoVista(msReal));
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)}/${f.getUTCFullYear()} ${dos(f.getUTCHours())}:${dos(f.getUTCMinutes())} UTC`;
}
