/**
 * Propuestas que puede hacer una persona (en la etapa 4, la IA al contestar) y que el motor
 * valida. Una propuesta nunca cambia el mundo por sí sola: el motor decide si cae dentro de la
 * autoridad de esa persona y de los límites. Lo que no pasa se descarta con su motivo.
 */
import { ajustarRelacion, type Relacion } from '@light-delay/personas';
import type { Nucleo } from './nucleo.js';
import { PARAMETROS_ECONOMIA } from './economia.js';

export type Propuesta =
  | { readonly tipo: 'ajustar-relacion'; readonly confianza?: number | undefined; readonly lealtad?: number | undefined; readonly roces?: number | undefined }
  /** Pedir plata de la caja de la empresa de la persona. */
  | { readonly tipo: 'gastar'; readonly monto: number; readonly concepto: string };

/** Puestos que pueden mover plata (propuesta) y hasta cuánto por pedido. */
export const AUTORIDAD_DE_GASTO: Readonly<Record<string, number>> = {
  'Gerente de operaciones': 10_000,
  'Jefa de planta': 10_000,
};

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
    if (p.tipo === 'ajustar-relacion') {
      const empresaId = persona.empresaId;
      if (!empresaId || !persona.relaciones[empresaId]) {
        rechazadas.push({ propuesta: p, motivo: 'No hay relación que ajustar.' });
        continue;
      }
      const ajuste: Partial<Relacion> = {
        ...(p.confianza !== undefined ? { confianza: p.confianza } : {}),
        ...(p.lealtad !== undefined ? { lealtad: p.lealtad } : {}),
        ...(p.roces !== undefined ? { roces: p.roces } : {}),
      };
      const nueva = ajustarRelacion(persona.relaciones[empresaId]!, ajuste);
      n = { ...n, mundo: { ...n.mundo, personas: { ...n.mundo.personas, [personaId]: { ...persona, relaciones: { ...persona.relaciones, [empresaId]: nueva } } } } };
      aplicadas.push(p);
      continue;
    }
    // gastar
    const limite = AUTORIDAD_DE_GASTO[persona.puesto];
    const empresa = persona.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
    if (limite === undefined) {
      rechazadas.push({ propuesta: p, motivo: `${persona.puesto} no tiene autoridad para mover plata.` });
    } else if (!Number.isInteger(p.monto) || p.monto <= 0) {
      rechazadas.push({ propuesta: p, motivo: 'El monto debe ser un entero positivo.' });
    } else if (p.monto > limite) {
      rechazadas.push({ propuesta: p, motivo: `Supera lo que ${persona.puesto} puede decidir solo (${limite}).` });
    } else if (!empresa || empresa.duenoUid === null) {
      rechazadas.push({ propuesta: p, motivo: 'Solo se gasta de la caja de la empresa del jugador.' });
    } else if (empresa.finanzas.caja - p.monto < -PARAMETROS_ECONOMIA.capitalSemilla) {
      rechazadas.push({ propuesta: p, motivo: 'La caja no lo soporta.' });
    } else {
      n = { ...n, mundo: { ...n.mundo, empresas: { ...n.mundo.empresas, [empresa.id]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja - p.monto } } } } };
      aplicadas.push(p);
    }
  }
  return { nucleo: n, aplicadas, rechazadas };
}
