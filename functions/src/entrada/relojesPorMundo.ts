import { mundoDe } from '@light-delay/modelo';
import type { Reloj } from '../juego/puertos/reloj.js';
import { RelojConDesfase } from './relojDeAdministrador.js';

/** Una pasada del segundo plano: un reloj y los mundos que viven en esa hora. */
export interface PasadaPorReloj {
  readonly etiqueta: string;
  readonly reloj: Reloj;
  /** Si este mundo le toca a esta pasada. */
  readonly leToca: (mundoId: string) => boolean;
}

/**
 * Cada mundo vive en un solo reloj: el real, o el de su administrador si lo adelantó. Esta es la única función que decide
 * qué reloj le toca a cada mundo, así que ningún mundo puede avanzar dos veces ni con una hora que no es la suya.
 * Hay una pasada por cada reloj distinto: la del reloj real recibe todos los mundos que no tienen reloj propio.
 */
export function pasadasPorReloj(relojReal: Reloj, cuentasConDesfase: readonly { readonly uid: string; readonly desfaseMs: number }[], pausaMs = 0): readonly PasadaPorReloj[] {
  const conRelojPropio = new Set(cuentasConDesfase.map((c) => mundoDe(c.uid)));
  return [
    { etiqueta: 'real', reloj: relojReal, leToca: (mundoId) => !conRelojPropio.has(mundoId) },
    ...cuentasConDesfase.map((c) => ({ etiqueta: mundoDe(c.uid), reloj: new RelojConDesfase(c.desfaseMs, pausaMs), leToca: (mundoId: string) => mundoId === mundoDe(c.uid) })),
  ];
}
