/**
 * Anotar lo que le pasó a un miembro (paso 6). El motor solo deja constancia del hecho: el historial, la confianza y lo
 * que la persona concluya de lo vivido son del proveedor de personas (etapa 4f). Los hechos esperan en el mundo hasta que
 * la capa de entrada los lleva al proveedor. Funciones puras.
 */
import { MAX_HECHOS_PENDIENTES } from '@light-delay/contrato';
import type { DatosMundo, HechoPendiente } from './nucleo.js';

export type Hecho = Omit<HechoPendiente, 'personaId'>;

/** Deja constancia del hecho. Si la persona no existe, no hace nada. Pasado el tope, se descartan los más viejos. */
export function registrarHecho(mundo: DatosMundo, personaId: string, hecho: Hecho): DatosMundo {
  if (!mundo.personas[personaId]) return mundo;
  const pendientes = [...(mundo.hechosPendientes ?? []), { personaId, ...hecho }];
  return { ...mundo, hechosPendientes: pendientes.slice(-MAX_HECHOS_PENDIENTES) };
}

/** Los hechos que esperan para una persona. */
export const hechosDe = (mundo: DatosMundo, personaId: string): readonly HechoPendiente[] => (mundo.hechosPendientes ?? []).filter((h) => h.personaId === personaId);
