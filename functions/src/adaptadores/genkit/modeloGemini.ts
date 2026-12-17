import type { ModeloIA, PedidoIA, UsoIA } from '../../puertos/modeloIA.js';

/** Modelo de Gemini (propuesta: se cambia acá o por configuración, sin tocar el resto). */
export const MODELO_GEMINI_POR_DEFECTO = 'gemini-3.5-flash-lite';

const FORMATO =
  'Contestá SOLO con un objeto JSON válido, sin texto alrededor, con esta forma: ' +
  '{"texto": string, "propuestas": [{"tipo":"ajustar-relacion","confianza"?:number,"lealtad"?:number,"roces"?:number} | {"tipo":"gastar","monto":number,"concepto":string} | ' +
  '{"tipo":"guardar-criterio","texto":string,"autonomia"?:"decide-solo"|"consulta-siempre","pagoMaximoSinConsultar"?:number} | ' +
  '{"tipo":"guardar-recuerdo","texto":string} | {"tipo":"cambiar-costumbre","texto":string,"parteCadaHoras"?:number,"largoDelParte"?:"breve"|"normal"|"completo"}]}. ' +
  '"propuestas" puede ir vacío.';

/**
 * Adaptador real: Genkit con el plugin de la API de Gemini. Se carga recién al primer uso
 * (arranque en frío más corto). La salida siempre se valida con el esquema del pedido.
 */
export class ModeloGemini implements ModeloIA {
  private ai: Promise<unknown> | undefined;

  constructor(
    private readonly claveApi: () => string,
    private readonly modelo: string = MODELO_GEMINI_POR_DEFECTO,
  ) {}

  private async cliente() {
    this.ai ??= (async () => {
      const { genkit } = await import('genkit');
      const { googleAI } = await import('@genkit-ai/google-genai');
      return { ai: genkit({ plugins: [googleAI({ apiKey: this.claveApi() })] }), googleAI };
    })();
    return (await this.ai) as {
      ai: { generate(o: unknown): Promise<{ text: string; usage?: { inputTokens?: number; outputTokens?: number } }> };
      googleAI: { model(nombre: string): unknown };
    };
  }

  async generar<T>(pedido: PedidoIA<T>): Promise<{ salida: T; uso: UsoIA }> {
    const { ai, googleAI } = await this.cliente();
    const t0 = Date.now();
    const r = await ai.generate({
      model: googleAI.model(this.modelo),
      system: `${pedido.sistema}\n${pedido.formatoJson ?? FORMATO}`,
      prompt: pedido.usuario,
      config: { maxOutputTokens: pedido.limiteTokensSalida, temperature: 0.8 },
    });
    const salida = pedido.esquema.parse(extraerJson(r.text));
    return { salida, uso: { modelo: this.modelo, tokensEntrada: r.usage?.inputTokens ?? 0, tokensSalida: r.usage?.outputTokens ?? 0, ms: Date.now() - t0 } };
  }
}

/** El modelo a veces envuelve el JSON en un bloque de código: se toma desde la primera llave hasta la última. */
export function extraerJson(texto: string): unknown {
  const a = texto.indexOf('{');
  const b = texto.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('La IA no devolvió JSON');
  return JSON.parse(texto.slice(a, b + 1));
}
