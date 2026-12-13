import type { ZodType } from 'zod';

export type TipoTrabajoIA = 'responder';

export interface UsoIA {
  readonly modelo: string;
  readonly tokensEntrada: number;
  readonly tokensSalida: number;
  readonly ms: number;
}

export interface PedidoIA<T> {
  readonly tarea: TipoTrabajoIA;
  /** Instrucciones estables (van primero: aprovechan el caché del modelo). */
  readonly sistema: string;
  /** Lo variable: el mundo, la persona y la conversación. */
  readonly usuario: string;
  readonly esquema: ZodType<T>;
  readonly limiteTokensSalida: number;
}

/** Puerto del modelo de lenguaje. El adaptador real (Genkit + Gemini) llega con la clave de la API. */
export interface ModeloIA {
  generar<T>(pedido: PedidoIA<T>): Promise<{ readonly salida: T; readonly uso: UsoIA }>;
}
