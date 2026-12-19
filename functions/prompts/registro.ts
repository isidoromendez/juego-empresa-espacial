/**
 * Lo común de las pruebas de prompts: el modelo real envuelto para que cada llamada deje a la vista el prompt
 * completo, lo que contestó el modelo y el error de validación si lo hubo (el esquema es el mismo que usa la app).
 */
import { ModeloGemini, MODELO_GEMINI_POR_DEFECTO } from '../src/juego/adaptadores/genkit/modeloGemini.js';
import type { ModeloIA, PedidoIA, UsoIA } from '../src/juego/puertos/modeloIA.js';

export const HAY_CLAVE = Boolean(process.env['GEMINI_API_KEY']);

export interface Llamada {
  readonly tarea: string;
  readonly sistema: string;
  readonly usuario: string;
  readonly salida?: unknown;
  readonly error?: string;
  readonly uso?: UsoIA;
}

export class ModeloGrabado implements ModeloIA {
  readonly llamadas: Llamada[] = [];
  private readonly real = new ModeloGemini(() => process.env['GEMINI_API_KEY'] ?? '', process.env['MODELO_GEMINI'] || MODELO_GEMINI_POR_DEFECTO);

  async generar<T>(pedido: PedidoIA<T>): Promise<{ salida: T; uso: UsoIA }> {
    const base = { tarea: pedido.tarea, sistema: pedido.sistema, usuario: pedido.usuario };
    try {
      const r = await this.real.generar(pedido);
      this.llamadas.push({ ...base, salida: r.salida, uso: r.uso });
      return r;
    } catch (e) {
      this.llamadas.push({ ...base, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  /** Lo que se imprime al final de cada caso: lo que vio el modelo y lo que contestó. */
  informe(): string {
    return this.llamadas
      .map((l, i) => `--- llamada ${i + 1} (${l.tarea}) ---\nUSUARIO:\n${l.usuario}\n${l.error ? `ERROR: ${l.error}` : `SALIDA: ${JSON.stringify(l.salida)}\nUSO: ${JSON.stringify(l.uso)}`}`)
      .join('\n');
  }
}
