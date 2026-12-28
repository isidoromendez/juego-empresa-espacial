/**
 * Propuestas que puede hacer una persona (en la etapa 4, la IA al contestar) y que el motor
 * valida. Una propuesta nunca cambia el mundo por sí sola: el motor decide si cae dentro de la
 * los límites del juego. Lo que no pasa se descarta con su motivo.
 */
import type { DatosMundo, Nucleo } from './nucleo.js';
import { registrarMovimientos, tasaDelMundo } from './dinero.js';
import { PARAMETROS_ECONOMIA, efectoEnCaja, pagoConImpuesto } from './economia.js';
import { MAX_GASTO_POR_PROPUESTA, ORGANIZACION_TALLER } from '@light-delay/contrato';

export type Propuesta =
  /** Pedir plata de la caja de la empresa de la persona. */
  | { readonly tipo: 'gastar'; readonly monto: number; readonly concepto: string };

export interface Rechazo {
  readonly propuesta: Propuesta;
  readonly motivo: string;
}

export interface ResultadoPropuestas {
  readonly nucleo: Nucleo;
  readonly aplicadas: readonly Propuesta[];
  readonly rechazadas: readonly Rechazo[];
}


export function aplicarPropuestas(nucleo: Nucleo, personaId: string, propuestas: readonly Propuesta[]): ResultadoPropuestas {
  let n = nucleo;
  const aplicadas: Propuesta[] = [];
  const rechazadas: Rechazo[] = [];

  for (const p of propuestas) {
    const persona = n.mundo.personas[personaId];
    if (!persona) {
      rechazadas.push({ propuesta: p, motivo: 'La persona no existe.' });
      continue;
    }
    // gastar
    const empresa = persona.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
    if (!Number.isInteger(p.monto) || p.monto <= 0) {
      rechazadas.push({ propuesta: p, motivo: 'El monto debe ser un entero positivo.' });
    } else if (p.monto > MAX_GASTO_POR_PROPUESTA) {
      rechazadas.push({ propuesta: p, motivo: `Supera el tope de un gasto por propuesta (${MAX_GASTO_POR_PROPUESTA}).` });
    } else if (!empresa || empresa.duenoUid === null) {
      rechazadas.push({ propuesta: p, motivo: 'Solo se gasta de la caja de la empresa del jugador.' });
    } else if (empresa.finanzas.caja + efectoEnCaja(pagoConImpuesto('gasto', p.monto, ORGANIZACION_TALLER, tasaDelMundo(n.mundo))) < -PARAMETROS_ECONOMIA.capitalSemilla) {
      rechazadas.push({ propuesta: p, motivo: 'La caja no lo soporta.' });
    } else {
      const gasto = pagoConImpuesto('gasto', p.monto, ORGANIZACION_TALLER, tasaDelMundo(n.mundo));
      const conCaja: DatosMundo = { ...n.mundo, empresas: { ...n.mundo.empresas, [empresa.id]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja + efectoEnCaja(gasto) } } } };
      n = { ...n, mundo: registrarMovimientos(conCaja, { empresaId: empresa.id, idBase: `gasto:${persona.id}:${n.avanzadoHasta}:${aplicadas.length}`, enMs: n.avanzadoHasta }, gasto) };
      aplicadas.push(p);
    }
  }
  return { nucleo: n, aplicadas, rechazadas };
}
