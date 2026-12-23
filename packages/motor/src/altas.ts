/**
 * Pedir que una persona se dé de alta en el proveedor de personas (etapa 4g). El motor no sortea rasgos, defectos ni
 * relaciones: deja el pedido en el mundo y la capa de entrada lo lleva. Funciones puras.
 */
import { MAX_ALTAS_PENDIENTES } from '@light-delay/contrato';
import type { AltaPendiente, DatosMundo } from './nucleo.js';

/**
 * El interés de área que trae un puesto: sin tablas ni nombres de tema, vale para cualquier puesto y rubro. Qué eventos le
 * importan a alguien con ese interés lo decide el clasificador de la bandeja, no el motor.
 */
export const interesDeArea = (puesto: string, empresa: string): string => `Un hecho de ${empresa} que le toca resolver, decidir o seguir de cerca a quien trabaja de ${puesto}, por lo que ese puesto hace todos los días.`.slice(0, 300);

export function pedirAlta(mundo: DatosMundo, alta: AltaPendiente): DatosMundo {
  return { ...mundo, altasPendientes: [...(mundo.altasPendientes ?? []), alta].slice(-MAX_ALTAS_PENDIENTES) };
}
