import { z } from 'zod';

/** Clave de idempotencia: un ULID generado en el celular. Reintentar por mala señal no duplica nada. */
export const Ulid = z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/, 'ULID inválido');

/** Versión actual del contrato. El servidor acepta la actual y la anterior (docs/arquitectura-backend.md, sección 12). */
export const VERSION_API = 1 as const;

/** Comandos del jugador, como unión discriminada. Hoy solo existe `ping`, de prueba;
 *  los reales se suman con el motor (`abrirSesion`, `enviarMensaje`, `decidir`, …). */
export const Comando = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('ping') }),
  /** Al abrir la app: pone el mundo al día (con avance resumido si estuviste mucho tiempo afuera). */
  z.object({ tipo: z.literal('abrirSesion') }),
  /** Escribe en un canal. El mensaje viaja a la velocidad de la luz hasta su destinatario. */
  z.object({ tipo: z.literal('enviarMensaje'), canalId: z.string().min(1).max(100), texto: z.string().trim().min(1).max(1000) }),
  /** Publica un aviso para un puesto: con el tiempo llegan candidatos. */
  z.object({ tipo: z.literal('publicarAviso'), puesto: z.string().trim().min(1).max(60) }),
  /** Pide el informe de RRHH sobre un candidato (lo redacta la IA con lo que RRHH percibió). */
  z.object({ tipo: z.literal('pedirInforme'), candidatoId: z.string().min(1).max(100) }),
  /** Elige una opción de una decisión abierta. */
  z.object({ tipo: z.literal('decidir'), decisionId: z.string().min(1).max(100), opcionId: z.string().min(1).max(100) }),
  /** Acepta un pedido de un cliente y le asigna una nave y un piloto: la nave sale ya. Si la nave sale de la Luna, el piloto es el que ya viene a bordo y `pilotoId` se omite. */
  z.object({ tipo: z.literal('aceptarPedido'), pedidoId: z.string().min(1).max(100), activoId: z.string().min(1).max(100), pilotoId: z.string().min(1).max(100).optional() }),
  /** Contrata a un candidato por el sueldo que pide. */
  z.object({ tipo: z.literal('contratar'), candidatoId: z.string().min(1).max(100) }),
  z.object({ tipo: z.literal('descartarCandidato'), candidatoId: z.string().min(1).max(100) }),
  /** Diagnóstico: manda un push completo de prueba a los dispositivos de la persona; el código lo identifica. */
  z.object({ tipo: z.literal('probarPush'), codigo: z.string().regex(/^[A-Z0-9]{3,8}$/) }),
  /** Solo cuentas de prueba: adelanta el reloj del mundo (para probar viajes y esperas sin esperar). El servidor lo niega al resto. */
  z.object({ tipo: z.literal('adelantarReloj'), minutos: z.number().int().min(1).max(60 * 24 * 10) }),
  /** Despide a alguien del equipo (se le paga un mes de indemnización). */
  z.object({ tipo: z.literal('despedir'), personaId: z.string().min(1).max(100) }),
  /** Crea el mundo del jugador con su empresa. El rubro es libre (la logística es solo un ejemplo). */
  z.object({
    tipo: z.literal('crearPartida'),
    nombreEmpresa: z.string().trim().min(1).max(60),
    rubro: z.string().trim().min(1).max(60),
    /** Primera sesión guiada (por defecto sí). Con `false` el mundo arranca ya con piloto y en tiempo real. */
    induccion: z.boolean().optional(),
  }),
]);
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
  z.object({ tipo: z.literal('partida-creada'), mundoId: z.string().min(1) }),
  z.object({ tipo: z.literal('aviso-publicado'), avisoId: z.string().min(1) }),
  z.object({ tipo: z.literal('decidido'), decisionId: z.string().min(1), salioMal: z.boolean(), texto: z.string() }),
  z.object({ tipo: z.literal('pedido-aceptado'), pedidoId: z.string().min(1), llegadaMs: z.number() }),
  z.object({ tipo: z.literal('contratado'), personaId: z.string().min(1), sueldo: z.number().min(0) }),
  z.object({ tipo: z.literal('candidato-descartado'), personaId: z.string().min(1) }),
  z.object({ tipo: z.literal('reloj-adelantado'), desfaseMs: z.number().int().min(0) }),
  z.object({ tipo: z.literal('push-probado'), dispositivos: z.number().int().min(0), enviados: z.number().int().min(0) }),
  z.object({ tipo: z.literal('despedido'), personaId: z.string().min(1), indemnizacion: z.number().min(0) }),
  z.object({ tipo: z.literal('informe'), candidatoId: z.string().min(1), texto: z.string().min(1) }),
  z.object({
    tipo: z.literal('mensaje-enviado'),
    mensajeId: z.string().min(1),
    /** Δt de ida, en ms. */
    demoraMs: z.number().min(0),
    txMs: z.number(),
    rxMs: z.number(),
    ackMs: z.number(),
  }),
  z.object({
    tipo: z.literal('sesion-abierta'),
    /** Eventos aplicados al ponerse al día. */
    procesados: z.number().int().min(0),
    /** `true` si la ausencia fue larga y se avanzó con el resumen. */
    resumido: z.boolean(),
  }),
]);
export type RespuestaComando = z.infer<typeof RespuestaComando>;
