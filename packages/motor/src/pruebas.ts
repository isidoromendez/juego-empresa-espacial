/** Ayudas solo para los tests (no se compila ni se exporta). */
import type { Nucleo } from './nucleo.js';

/** La misma empresa sin gerente de operaciones: así los pedidos y las naves los maneja el dueño, como en los tests del camino manual. */
export const sinGerente = (n: Nucleo): Nucleo => ({
  ...n,
  agenda: n.agenda.filter((e) => e.tipo !== 'parte-del-miembro'),
  mundo: { ...n.mundo, personas: Object.fromEntries(Object.entries(n.mundo.personas).filter(([, p]) => !/operaciones/i.test(p.puesto))) },
});
