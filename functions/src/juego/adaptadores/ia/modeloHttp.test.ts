import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ErrorDeIA } from '../../puertos/errorDeIA.js';
import { type Fetch, ModeloHttp } from './modeloHttp.js';

const pedido = { tarea: 'responder', sistema: 'S', usuario: 'U', esquema: z.object({ texto: z.string() }), limiteTokensSalida: 300 } as const;
const responder = (status: number, cuerpo: unknown) => async () => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });

function espiar(status: number, cuerpo: unknown) {
  const llamadas: { url: string; headers: Record<string, string>; body: { model?: string; max_tokens?: number; max_completion_tokens?: number; system?: string; messages?: unknown } }[] = [];
  const http: Fetch = async (url, init) => { llamadas.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return responder(status, cuerpo)(); };
  return { http, llamadas };
}

describe('modelos por API REST', () => {
  it('Anthropic: arma el pedido con su cabecera y lee texto y tokens', async () => {
    const { http, llamadas } = espiar(200, { content: [{ type: 'text', text: 'Acá va: {"texto":"hola"}' }], usage: { input_tokens: 11, output_tokens: 5 }, stop_reason: 'end_turn' });
    const r = await new ModeloHttp('anthropic', 'clave-a', 'claude-haiku-5-5', undefined, http).generar(pedido);
    expect(r.salida).toEqual({ texto: 'hola' });
    expect(r.uso).toMatchObject({ modelo: 'claude-haiku-5-5', tokensEntrada: 11, tokensSalida: 5 });
    expect(llamadas[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    expect(llamadas[0]!.headers['x-api-key']).toBe('clave-a');
    expect(llamadas[0]!.body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 300, messages: [{ role: 'user', content: 'U' }] });
    expect(llamadas[0]!.body.system).toContain('S');
  });

  it('OpenAI: usa max_completion_tokens y la cabecera Bearer', async () => {
    const { http, llamadas } = espiar(200, { choices: [{ message: { content: '{"texto":"ok"}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    const r = await new ModeloHttp('openai', 'clave-o', 'gpt-5-mini', undefined, http).generar(pedido);
    expect(r.salida.texto).toBe('ok');
    expect(r.uso).toMatchObject({ tokensEntrada: 7, tokensSalida: 3 });
    expect(llamadas[0]!.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(llamadas[0]!.headers.authorization).toBe('Bearer clave-o');
    expect(llamadas[0]!.body.max_completion_tokens).toBe(300);
    expect(llamadas[0]!.body.max_tokens).toBeUndefined();
  });

  it('compatible: va a la dirección base del jugador con max_tokens', async () => {
    const { http, llamadas } = espiar(200, { choices: [{ message: { content: '{"texto":"x"}' } }] });
    await new ModeloHttp('compatible', 'k', 'llama-3', 'https://openrouter.ai/api/v1', http).generar(pedido);
    expect(llamadas[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(llamadas[0]!.body.max_tokens).toBe(300);
  });

  it.each([[401, 'invalida'], [403, 'invalida'], [429, 'sin-credito'], [402, 'sin-credito'], [500, 'otro']])('estado %i → %s', async (estado, codigo) => {
    const { http } = espiar(estado, { error: 'x' });
    await expect(new ModeloHttp('openai', 'k', 'm', undefined, http).generar(pedido)).rejects.toMatchObject({ codigo });
  });

  it('si no se puede llegar al proveedor, es un error de IA "otro"; si la respuesta no cumple el esquema, falla sin culpar a la key', async () => {
    const caido: Fetch = async () => { throw new Error('ECONNRESET'); };
    await expect(new ModeloHttp('openai', 'k', 'm', undefined, caido).generar(pedido)).rejects.toBeInstanceOf(ErrorDeIA);
    const { http } = espiar(200, { choices: [{ message: { content: '{"otra":1}' } }] });
    const e = await new ModeloHttp('openai', 'k', 'm', undefined, http).generar(pedido).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(ErrorDeIA);
  });
});
