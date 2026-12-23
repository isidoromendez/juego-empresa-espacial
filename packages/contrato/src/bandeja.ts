/**
 * La bandeja de cada miembro y el registro de lo que decidió el router (docs/arquitectura-miembros-y-modelos.md, sección 23,
 * etapa 4, propuesta). Una entrada es un evento que le llegó a un miembro por uno de sus intereses, con el motivo; una
 * decisión es lo que el router vio y resolvió con un evento (a quién se lo mandó, con qué puntajes y si salió del caché),
 * para poder revisar después por qué alguien se enteró o no.
 */
import { z } from 'zod';
import { Entidad } from './eventos.js';
import { MAX_INTERESES_EN_UNA_ENTRADA, MAX_LARGO_DE_EVENTO, MAX_LARGO_DE_INTERES, MAX_PUNTAJES_EN_EL_REGISTRO } from './topes.js';

const Id = z.string().min(1).max(64);
const Etiqueta = z.string().trim().min(1).max(40);
const InstanteMs = z.number().int().nonnegative();

/** Cómo se decidió que el evento le importaba: filtro exacto, clasificador, o la respuesta guardada de una clasificación anterior. */
export const VIAS_DE_ENTREGA = ['filtro', 'clasificador', 'cache'] as const;
export const ViaDeEntrega = z.enum(VIAS_DE_ENTREGA);
export type ViaDeEntrega = z.infer<typeof ViaDeEntrega>;

export const EntradaDeBandeja = z.object({
  eventoId: Id,
  personaId: Id,
  empresaId: Id,
  /** Cuándo pasó lo del evento. */
  enMs: InstanteMs,
  /** Cuándo el router se lo puso en la bandeja. */
  enrutadaEnMs: InstanteMs,
  tipo: Etiqueta,
  entidad: Entidad.optional(),
  estado: Etiqueta.optional(),
  texto: z.string().trim().min(1).max(MAX_LARGO_DE_EVENTO),
  /** Los intereses suyos con los que calzó (el primero es el que da el motivo). */
  interesIds: z.array(Id).min(1).max(MAX_INTERESES_EN_UNA_ENTRADA),
  motivo: z.string().trim().min(1).max(MAX_LARGO_DE_INTERES),
  via: ViaDeEntrega,
  /** Solo si lo dijo el clasificador en esta pasada. */
  puntaje: z.number().min(0).max(1).optional(),
});
export type EntradaDeBandeja = z.infer<typeof EntradaDeBandeja>;

export const DecisionDeBandeja = z.object({
  eventoId: Id,
  empresaId: Id,
  tipo: Etiqueta,
  enMs: InstanteMs,
  enrutadaEnMs: InstanteMs,
  /** ¿Se le preguntó al clasificador en esta pasada? */
  clasificado: z.boolean(),
  /** ¿Se usó lo guardado de una clasificación anterior? */
  deCache: z.boolean(),
  /** Si el clasificador falló y ya no se reintenta. */
  error: z.string().max(200).optional(),
  /** Puntaje que dio el clasificador a cada interés (clave `personaId|interesId`). Solo si se lo preguntó. */
  puntajes: z.record(z.string(), z.number().min(0).max(1)).refine((p) => Object.keys(p).length <= MAX_PUNTAJES_EN_EL_REGISTRO),
  entregados: z.array(z.object({ personaId: Id, via: ViaDeEntrega })),
  /** Entradas que no se pusieron porque el miembro ya había llegado al tope de esta pasada. */
  descartadas: z.number().int().nonnegative(),
});
export type DecisionDeBandeja = z.infer<typeof DecisionDeBandeja>;
