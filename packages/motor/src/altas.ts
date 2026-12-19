/**
 * Pedir que una persona se dé de alta en el proveedor de personas (etapa 4g). El motor no sortea rasgos, defectos ni
 * relaciones: deja el pedido en el mundo y la capa de entrada lo lleva. Funciones puras.
 */
import { MAX_ALTAS_PENDIENTES } from '@light-delay/contrato';
import type { AltaPendiente, DatosMundo } from './nucleo.js';

export function pedirAlta(mundo: DatosMundo, alta: AltaPendiente): DatosMundo {
  return { ...mundo, altasPendientes: [...(mundo.altasPendientes ?? []), alta].slice(-MAX_ALTAS_PENDIENTES) };
}
