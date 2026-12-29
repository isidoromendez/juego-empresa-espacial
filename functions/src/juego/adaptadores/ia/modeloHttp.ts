import { extraerJson } from '../genkit/modeloGemini.js';
import { ErrorDeIA, codigoDeEstadoHttp } from '../../puertos/errorDeIA.js';
import type { ModeloIA, PedidoIA, UsoIA } from '../../puertos/modeloIA.js';

type Respuesta = { ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> };
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<Respuesta>;

export type ProveedorHttp = 'anthropic' | 'openai' | 'compatible';

const FORMATO =
  'Contestá SOLO con un objeto JSON válido, sin texto alrededor, con esta forma: ' +
  '{"texto": string, "propuestas": [{"tipo":"ajustar-relacion","confianza"?:number,"lealtad"?:number,"roces"?:number} | {"tipo":"gastar","monto":number,"concepto":string}]}. ' +
  '"propuestas" puede ir vacío.';

const PLAZO_MS = 60_000;

interface Armado { readonly url: string; readonly headers: Record<string, string>; readonly cuerpo: unknown }
interface Leido { readonly texto: string; readonly motivo?: string | undefined; readonly entrada: number; readonly salida: number }

const num = (x: unknown): number => (typeof x === 'number' ? x : 0);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});

/**
 * Modelos por la API REST de cada proveedor, sin librerías: Anthropic, OpenAI y cualquier servicio compatible con la API de OpenAI
 * (OpenRouter, Groq, etc., con la dirección base que da el jugador, ya validada). La salida siempre se valida con el esquema del pedido.
 */
export class ModeloHttp implements ModeloIA {
  constructor(
    private readonly proveedor: ProveedorHttp,
    private readonly clave: string,
    private readonly modelo: string,
    private readonly baseUrl?: string,
    private readonly http: Fetch = (url, init) => fetch(url, init),
  ) {}

  private armar(pedido: PedidoIA<unknown>): Armado {
    const sistema = `${pedido.sistema}\n${pedido.formatoJson ?? FORMATO}`;
    if (this.proveedor === 'anthropic') {
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: { 'x-api-key': this.clave, 'anthropic-version': '2023-06-01' },
        cuerpo: { model: this.modelo, max_tokens: pedido.limiteTokensSalida, temperature: 0.8, system: sistema, messages: [{ role: 'user', content: pedido.usuario }] },
      };
    }
    const mensajes = [{ role: 'system', content: sistema }, { role: 'user', content: pedido.usuario }];
    if (this.proveedor === 'openai') {
      // Los modelos nuevos de OpenAI piden `max_completion_tokens` y solo aceptan la temperatura por defecto.
      return { url: 'https://api.openai.com/v1/chat/completions', headers: { authorization: `Bearer ${this.clave}` }, cuerpo: { model: this.modelo, max_completion_tokens: pedido.limiteTokensSalida, messages: mensajes } };
    }
    return { url: `${this.baseUrl ?? ''}/chat/completions`, headers: { authorization: `Bearer ${this.clave}` }, cuerpo: { model: this.modelo, max_tokens: pedido.limiteTokensSalida, temperature: 0.8, messages: mensajes } };
  }

  private leer(json: unknown): Leido {
    const j = obj(json);
    if (this.proveedor === 'anthropic') {
      const partes = Array.isArray(j.content) ? j.content : [];
      const texto = partes.map((p) => (obj(p).type === 'text' ? String(obj(p).text ?? '') : '')).join('');
      return { texto, motivo: typeof j.stop_reason === 'string' ? j.stop_reason : undefined, entrada: num(obj(j.usage).input_tokens), salida: num(obj(j.usage).output_tokens) };
    }
    const eleccion = obj(Array.isArray(j.choices) ? j.choices[0] : undefined);
    return { texto: String(obj(eleccion.message).content ?? ''), motivo: typeof eleccion.finish_reason === 'string' ? eleccion.finish_reason : undefined, entrada: num(obj(j.usage).prompt_tokens), salida: num(obj(j.usage).completion_tokens) };
  }

  async generar<T>(pedido: PedidoIA<T>): Promise<{ salida: T; uso: UsoIA }> {
    const t0 = Date.now();
    const a = this.armar(pedido);
    let r: Respuesta;
    try {
      r = await this.http(a.url, { method: 'POST', headers: { 'content-type': 'application/json', ...a.headers }, body: JSON.stringify(a.cuerpo), signal: AbortSignal.timeout(PLAZO_MS) });
    } catch (e) {
      throw new ErrorDeIA('otro', `No se pudo llegar al proveedor: ${(e as Error).message}`);
    }
    if (!r.ok) {
      // Se cuenta el estado y el cuerpo, que dice el motivo; la clave nunca viaja en la respuesta.
      const detalle = (await r.text().catch(() => '')).slice(0, 300);
      throw new ErrorDeIA(codigoDeEstadoHttp(r.status), `El proveedor respondió ${r.status}${detalle ? `: ${detalle}` : ''}`);
    }
    const l = this.leer(await r.json());
    const salida = pedido.esquema.parse(extraerJson(l.texto, l.motivo));
    return { salida, uso: { modelo: this.modelo, tokensEntrada: l.entrada, tokensSalida: l.salida, ms: Date.now() - t0 } };
  }
}
