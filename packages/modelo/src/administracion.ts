import { z } from 'zod';

/**
 * Consultas y acciones de la aplicación de administración (idea 10; docs/ideas.md). Las contesta una función aparte
 * (`administracion`) que exige que el mail de quien llama esté en la lista de administradores. Todo es de solo lectura
 * salvo `eliminar-mundo`, que pide escribir el id del mundo como confirmación y queda en el registro de auditoría.
 */
export const ConsultaAdmin = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('mundos') }),
  z.object({ tipo: z.literal('mundo'), mundoId: z.string().min(1).max(120) }),
  z.object({ tipo: z.literal('miembro'), mundoId: z.string().min(1).max(120), personaId: z.string().min(1).max(120) }),
  z.object({ tipo: z.literal('detalle'), mundoId: z.string().min(1).max(120) }),
  z.object({
    tipo: z.literal('perilla'),
    mundoId: z.string().min(1).max(120),
    perilla: z.discriminatedUnion('tipo', [
      z.object({ tipo: z.literal('gasto-publico'), monto: z.number().int().positive().max(1_000_000_000) }),
      z.object({ tipo: z.literal('consumo-final'), monto: z.number().int().positive().max(1_000_000_000) }),
      z.object({ tipo: z.literal('tasa-del-banco'), tasaMensual: z.number().min(0).max(1) }),
    ]),
  }),
  /** El interruptor de la plataforma: ver el estado, detenerla (fácil) y reanudarla (doble llave: login reciente más la clave de reanudación). */
  z.object({ tipo: z.literal('plataforma') }),
  z.object({ tipo: z.literal('plataforma-detener') }),
  z.object({ tipo: z.literal('plataforma-reanudar'), clave: z.string().min(1).max(200) }),
  z.object({ tipo: z.literal('eliminar-mundo'), mundoId: z.string().min(1).max(120), confirmacion: z.string().max(120) }),
]);
export type ConsultaAdmin = z.infer<typeof ConsultaAdmin>;

/** Un bloque de la pantalla: un título y filas de texto ya armadas por el servidor (con las horas en hora de Buenos Aires). */
export const SeccionAdmin = z.object({
  titulo: z.string(),
  filas: z.array(z.object({ etiqueta: z.string().optional(), valor: z.string() })),
});
export type SeccionAdmin = z.infer<typeof SeccionAdmin>;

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
  /** Por qué no se lo despertó para atenderlas (cupo agotado o falla), si quedó anotado. */
  sinDespertar: z.string().optional(),
});
export type MiembroAdmin = z.infer<typeof MiembroAdmin>;

export const RespuestaAdmin = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('mundos'),
    mundos: z.array(z.object({ mundoId: z.string(), /** Mail del dueño del mundo, para saber de quién es. */ correo: z.string().optional(), proximoEventoMs: z.number().optional(), ultimaAperturaMs: z.number().optional() })),
  }),
  z.object({
    tipo: z.literal('mundo'),
    mundoId: z.string(),
    /** La hora del servidor y hasta dónde avanzó el mundo: si se separan mucho, el segundo plano no está corriendo. */
    ahoraMs: z.number(),
    avanzadoHastaMs: z.number(),
    secciones: z.array(SeccionAdmin),
    miembros: z.array(MiembroAdmin),
  }),
  z.object({
    tipo: z.literal('miembro'),
    mundoId: z.string(),
    personaId: z.string(),
    nombre: z.string(),
    secciones: z.array(SeccionAdmin),
  }),
  z.object({ tipo: z.literal('detalle'), mundoId: z.string(), secciones: z.array(SeccionAdmin) }),
  z.object({ tipo: z.literal('plataforma'), estado: z.enum(['activa', 'detenida']), secciones: z.array(SeccionAdmin) }),
  z.object({ tipo: z.literal('mundo-eliminado'), mundoId: z.string() }),
  z.object({ tipo: z.literal('perilla-aplicada'), mundoId: z.string(), resultado: z.string() }),
]);
export type RespuestaAdmin = z.infer<typeof RespuestaAdmin>;
