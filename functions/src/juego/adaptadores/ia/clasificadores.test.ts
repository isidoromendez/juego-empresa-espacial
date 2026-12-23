import type { EntradaDeClasificar, Evento, Interes } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { ClasificadorConModelo } from './clasificadorConModelo.js';
import { ClasificadorConRespaldo } from './clasificadorConRespaldo.js';
import { ClasificadorDecision2 } from './clasificadorDecision2.js';
import { ClasificadorFalso } from './clasificadorFalso.js';
import { ModeloFalso } from './modeloFalso.js';

const evento: Evento = { id: 'ev-1', empresaId: 'e-1', enMs: 1000, tipo: 'pedido-nuevo', estado: 'abierto', texto: 'Llegó un pedido nuevo de Selene.' };
const interes = (id: string, texto: string): Interes => ({ id, personaId: 'p-1', clase: 'area', texto, desdeMs: 0 });
const entrada: EntradaDeClasificar = { evento, intereses: [interes('c0', 'todo lo de pedidos'), interes('c1', 'contratación')] };

describe('ClasificadorDecision2', () => {
  const http = (cuerpo: unknown, ok = true) => {
    const vistos: { url: string; init: { method: string; headers: Record<string, string>; body: string } }[] = [];
    const f = async (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => {
      vistos.push({ url, init });
      return { ok, status: ok ? 200 : 503, json: async () => cuerpo };
    };
    return { f, vistos };
  };

  it('manda una pregunta por interés y devuelve el puntaje de cada uno', async () => {
    const { f, vistos } = http({ answers: { c0: { type: 'noul', noul: 0.93, confidence: 0.9 }, c1: { type: 'noul', noul: 0.02, confidence: 0.9 } } });
    const r = await new ClasificadorDecision2(() => 'CLAVE', 'gemini-decision-2', f).clasificar(entrada);
    expect(r.puntajes).toEqual({ c0: 0.93, c1: 0.02 });
    const { url, init } = vistos[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/decisions');
    expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe('CLAVE');
    const cuerpo = JSON.parse(init.body) as { model: string; input: string; questions: Record<string, { type: string; instructions: string }> };
    expect(cuerpo.model).toBe('gemini-decision-2');
    expect(cuerpo.input).toContain('pedido-nuevo');
    expect(cuerpo.input).toContain('Llegó un pedido nuevo de Selene.');
    expect(Object.keys(cuerpo.questions)).toEqual(['c0', 'c1']);
    expect(cuerpo.questions['c0']).toMatchObject({ type: 'noul' });
    expect(cuerpo.questions['c0']!.instructions).toContain('todo lo de pedidos');
  });

  it('un interés sin respuesta cuenta como cero', async () => {
    const { f } = http({ answers: { c0: { noul: 0.8 } } });
    expect((await new ClasificadorDecision2(() => 'k', undefined, f).clasificar(entrada)).puntajes).toEqual({ c0: 0.8, c1: 0 });
  });

  it('si el servicio responde con error, la falla se propaga', async () => {
    const { f } = http({}, false);
    await expect(new ClasificadorDecision2(() => 'k', undefined, f).clasificar(entrada)).rejects.toThrow('503');
  });

  it('si la respuesta no tiene la forma esperada, falla', async () => {
    const { f } = http({ algo: 1 });
    await expect(new ClasificadorDecision2(() => 'k', undefined, f).clasificar(entrada)).rejects.toThrow();
  });
});

describe('ClasificadorConModelo', () => {
  it('le pide al modelo los puntajes y rellena con cero los que faltan', async () => {
    const modelo = new ModeloFalso(() => ({ puntajes: { c0: 0.7 } }));
    const r = await new ClasificadorConModelo(modelo).clasificar(entrada);
    expect(r.puntajes).toEqual({ c0: 0.7, c1: 0 });
    const p = modelo.pedidos[0]!;
    expect(p.tarea).toBe('lectura');
    expect(p.usuario).toContain('c1: contratación');
  });
});

describe('ClasificadorConRespaldo', () => {
  const rota = { clasificar: async (): Promise<never> => { throw new Error('primera'); } };
  const rota2 = { clasificar: async (): Promise<never> => { throw new Error('segunda'); } };

  it('usa el primero si anda, y no toca el respaldo', async () => {
    const respaldo = new ClasificadorFalso(() => 0.1);
    const r = await new ClasificadorConRespaldo(new ClasificadorFalso(() => 0.9), respaldo).clasificar(entrada);
    expect(r.puntajes['c0']).toBe(0.9);
    expect(respaldo.llamadas).toHaveLength(0);
  });

  it('si el primero falla, usa el respaldo', async () => {
    const r = await new ClasificadorConRespaldo(rota, new ClasificadorFalso(() => 0.4)).clasificar(entrada);
    expect(r.puntajes['c0']).toBe(0.4);
  });

  it('si fallan los dos, propaga la falla del primero', async () => {
    await expect(new ClasificadorConRespaldo(rota, rota2).clasificar(entrada)).rejects.toThrow('primera');
  });
});
