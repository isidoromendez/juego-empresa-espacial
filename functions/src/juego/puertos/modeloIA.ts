import type { ZodType } from 'zod';

export type TipoTrabajoIA = 'responder' | 'informe' | 'ecosistema' | 'plantilla' | 'lectura';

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
  /** Cómo debe verse el JSON de la respuesta (si no se indica, el de `responder`). */
  readonly formatoJson?: string;
}

/** Puerto del modelo de lenguaje. El adaptador real (Genkit + Gemini) llega con la clave de la API. */
export interface ModeloIA {
  generar<T>(pedido: PedidoIA<T>): Promise<{ readonly salida: T; readonly uso: UsoIA }>;
}
