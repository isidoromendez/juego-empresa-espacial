/**
 * Eventos e intereses de la bandeja (docs/arquitectura-miembros-y-modelos.md, sección 23, propuesta).
 * Un evento es un hecho del mundo, con tipo, entidad, estado y un texto corto en castellano. Un interés es dato del
 * miembro (no código): un texto en sus palabras, un filtro exacto opcional y un vencimiento. Quién se entera de qué
 * lo decide el router con esto y nada más; no hay temas ni puestos cableados.
 */
import { z } from 'zod';
import { MAX_INTERESES_POR_CLASIFICACION, MAX_LARGO_DE_EVENTO, MAX_LARGO_DE_INTERES } from './topes.js';

const Id = z.string().min(1).max(64);
const Etiqueta = z.string().trim().min(1).max(40);
const InstanteMs = z.number().int().nonnegative();

export const Entidad = z.object({ tipo: Etiqueta, id: Id });
export type Entidad = z.infer<typeof Entidad>;

export const Evento = z.object({
  id: Id,
  empresaId: Id,
  enMs: InstanteMs,
  tipo: Etiqueta,
  entidad: Entidad.optional(),
  estado: Etiqueta.optional(),
  texto: z.string().trim().min(1).max(MAX_LARGO_DE_EVENTO),
  /** Si el evento es para una sola persona (un mensaje de un compañero), el router se lo entrega a ella sin clasificar. */
  paraPersonaId: Id.optional(),
});
export type Evento = z.infer<typeof Evento>;

/** Filtro exacto sobre los campos del evento: sin costo y sin falsos negativos. Todos los campos presentes tienen que coincidir. */
export const FiltroDeInteres = z.object({ tipo: Etiqueta.optional(), entidadTipo: Etiqueta.optional(), entidadId: Id.optional(), estado: Etiqueta.optional() });
export type FiltroDeInteres = z.infer<typeof FiltroDeInteres>;

export const CLASES_DE_INTERES = ['area', 'propio'] as const;
export const Interes = z.object({
  id: Id,
  personaId: Id,
  /** De área: viene con el rol y es permanente. Propio: lo pide el miembro y lo baja él mismo o vence. */
  clase: z.enum(CLASES_DE_INTERES),
  texto: z.string().trim().min(1).max(MAX_LARGO_DE_INTERES),
  filtro: FiltroDeInteres.optional(),
  desdeMs: InstanteMs,
  /** Sin vencimiento solo en los de área. */
  venceMs: InstanteMs.optional(),
});
export type Interes = z.infer<typeof Interes>;

/** ¿El evento cumple el filtro exacto? Un filtro vacío no cumple nada: un interés sin filtro pasa por el clasificador. */
export function cumpleFiltro(evento: Evento, filtro: FiltroDeInteres | undefined): boolean {
  if (!filtro) return false;
  const campos = Object.values(filtro).filter((v) => v !== undefined);
  if (campos.length === 0) return false;
  if (filtro.tipo !== undefined && filtro.tipo !== evento.tipo) return false;
  if (filtro.entidadTipo !== undefined && filtro.entidadTipo !== evento.entidad?.tipo) return false;
  if (filtro.entidadId !== undefined && filtro.entidadId !== evento.entidad?.id) return false;
  if (filtro.estado !== undefined && filtro.estado !== evento.estado) return false;
  return true;
}

/** Lo que se le pregunta al clasificador: un evento y los intereses vigentes que no se resolvieron con un filtro exacto. */
export const EntradaDeClasificar = z.object({ evento: Evento, intereses: z.array(Interes).min(1).max(MAX_INTERESES_POR_CLASIFICACION) });
export type EntradaDeClasificar = z.infer<typeof EntradaDeClasificar>;

/** Probabilidad (0 a 1) de que el evento le importe al interés, por id de interés. */
export const SalidaDeClasificar = z.object({ puntajes: z.record(Id, z.number().min(0).max(1)) });
export type SalidaDeClasificar = z.infer<typeof SalidaDeClasificar>;
