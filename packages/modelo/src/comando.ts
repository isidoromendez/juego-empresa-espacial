import { z } from 'zod';

/** Clave de idempotencia: un ULID generado en el celular. Reintentar por mala señal no duplica nada. */
export const Ulid = z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/, 'ULID inválido');

/** Versión actual del contrato. El servidor acepta la actual y la anterior (docs/arquitectura-backend.md, sección 12). */
export const VERSION_API = 1 as const;

/** Comandos del jugador, como unión discriminada. Hoy solo existe `ping`, de prueba;
 *  los reales se suman con el motor (`abrirSesion`, `enviarMensaje`, `decidir`, …). */
export const Comando = z.discriminatedUnion('tipo', [z.object({ tipo: z.literal('ping') })]);
export type Comando = z.infer<typeof Comando>;

/** `mundoId` se suma cuando exista el mundo (PR 2.1). */
export const PedidoComando = z.object({
  idempotencia: Ulid,
  versionApi: z.literal(VERSION_API),
  cmd: Comando,
});
export type PedidoComando = z.infer<typeof PedidoComando>;

export const RespuestaComando = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('pong'), uid: z.string(), ahora: z.iso.datetime() }),
]);
export type RespuestaComando = z.infer<typeof RespuestaComando>;
