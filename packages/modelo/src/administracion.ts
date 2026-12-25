import { z } from 'zod';

/**
 * Consultas de solo lectura de la aplicación de administración (idea 10, primera rebanada; docs/ideas.md).
 * Las contesta una función aparte (`administracion`) que exige que el mail de quien llama esté en la lista de
 * administradores; nada de acá modifica el mundo.
 */
export const ConsultaAdmin = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('mundos') }),
  z.object({ tipo: z.literal('miembros'), mundoId: z.string().min(1).max(120) }),
]);
export type ConsultaAdmin = z.infer<typeof ConsultaAdmin>;

const TareaSumadaAdmin = z.object({ pedidaMs: z.number(), nota: z.string() });

export const MiembroAdmin = z.object({
  id: z.string(),
  nombre: z.string(),
  puesto: z.string().optional(),
  /** Los despertadores que se puso a futuro (con lo que prometió) y las tareas que se le sumaron a cada uno. */
  despertadoresPendientes: z.array(z.object({ enMs: z.number(), nota: z.string().optional(), tambien: z.array(TareaSumadaAdmin) })),
  /** Si ya le llegó la hora de un despertador y todavía no lo atendió (se lo despierta en la próxima pasada). */
  despertadorVencido: z.object({ hastaMs: z.number(), nota: z.string().optional() }).optional(),
  /** Si tiene novedades en su bandeja que todavía no se le contaron. */
  entradasSinVer: z.boolean(),
});
export type MiembroAdmin = z.infer<typeof MiembroAdmin>;

export const RespuestaAdmin = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('mundos'),
    mundos: z.array(z.object({ mundoId: z.string(), proximoEventoMs: z.number().optional(), ultimaAperturaMs: z.number().optional() })),
  }),
  z.object({
    tipo: z.literal('miembros'),
    mundoId: z.string(),
    /** La hora del servidor y hasta dónde avanzó el mundo: si se separan mucho, el segundo plano no está corriendo. */
    ahoraMs: z.number(),
    avanzadoHastaMs: z.number(),
    miembros: z.array(MiembroAdmin),
  }),
]);
export type RespuestaAdmin = z.infer<typeof RespuestaAdmin>;
