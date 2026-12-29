import type { ConfigDeIALeida, EstadoDeIA } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { enMundo } from '../../puertos/contextoDeMundo.js';
import { ErrorDeIA } from '../../puertos/errorDeIA.js';
import type { ModeloIA } from '../../puertos/modeloIA.js';
import type { IADelJugador, RepositorioDeIA } from '../../puertos/repositorioDeIA.js';
import { type Fetch } from './modeloHttp.js';
import { ModeloPorJugador, codigoDeTexto } from './modeloPorJugador.js';

const pedido = { tarea: 'responder', sistema: 'S', usuario: 'U', esquema: z.object({ texto: z.string() }), limiteTokensSalida: 100 } as const;

class RepoEnMemoria implements RepositorioDeIA {
  datos = new Map<string, IADelJugador>();
  lecturas = 0;
  async leer(uid: string) { this.lecturas++; return this.datos.get(uid) ?? null; }
  async guardar() {}
  async borrar() {}
  async marcarEstado(uid: string, estado: EstadoDeIA, mensaje: string | undefined) { const d = this.datos.get(uid)!; this.datos.set(uid, { ...d, config: { ...d.config, estado, ...(mensaje ? { mensaje } : {}) } }); }
  poner(uid: string, c: Partial<ConfigDeIALeida> & { clave?: string | null } = {}) {
    const { clave, ...resto } = c;
    this.datos.set(uid, { config: { proveedor: 'openai', modelo: 'gpt-5-mini', ultimos4: '1234', estado: 'ok', actualizadoMs: 0, ...resto }, clave: clave === undefined ? 'sk-propia-1234' : clave });
  }
}

const casa: ModeloIA = { generar: async () => ({ salida: { texto: 'de la casa' } as never, uso: { modelo: 'casa', tokensEntrada: 0, tokensSalida: 0, ms: 0 } }) };
const respuestaOk: Fetch = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"texto":"del jugador"}' } }] }), text: async () => '' });

function armar(http: Fetch = respuestaOk, admins: string[] = []) {
  const repo = new RepoEnMemoria();
  let t = 1_000;
  const m = new ModeloPorJugador({ repo, esAdministrador: async (u) => admins.includes(u), casa, claveDeLaCasa: () => 'clave-casa', ahora: () => (t += 60_000), resolver: async () => ['8.8.8.8'], http });
  return { repo, m };
}

describe('el modelo de cada jugador', () => {
  it('usa la IA del dueño del mundo, con su proveedor, modelo y key', async () => {
    const vistas: string[] = [];
    const { repo, m } = armar(async (url, init) => { vistas.push(`${url}|${init.headers.authorization}`); return respuestaOk(url, init); });
    repo.poner('ana');
    const r = await enMundo('m-ana', () => m.generar(pedido));
    expect(r.salida.texto).toBe('del jugador');
    expect(vistas).toEqual(['https://api.openai.com/v1/chat/completions|Bearer sk-propia-1234']);
  });

  it('dos jugadores al mismo tiempo no se mezclan', async () => {
    const vistas: string[] = [];
    const { repo, m } = armar(async (url, init) => { vistas.push(init.headers.authorization!); await new Promise((r) => setTimeout(r, 5)); return respuestaOk(url, init); });
    repo.poner('ana', { clave: 'clave-de-ana-1' });
    repo.poner('beto', { clave: 'clave-de-beto-2' });
    await Promise.all([enMundo('m-ana', () => m.generar(pedido)), enMundo('m-beto', () => m.generar(pedido))]);
    expect(vistas.sort()).toEqual(['Bearer clave-de-ana-1', 'Bearer clave-de-beto-2']);
  });

  it('sin key (y sin ser administrador) no llama a nadie y no usa la de la casa', async () => {
    const { m } = armar();
    await expect(enMundo('m-ana', () => m.generar(pedido))).rejects.toMatchObject({ codigo: 'sin-clave' });
    expect(await m.disponible('m-ana')).toBe(false);
  });

  it('sin contexto de mundo tampoco llama a nadie', async () => {
    const { m } = armar();
    await expect(m.generar(pedido)).rejects.toBeInstanceOf(ErrorDeIA);
  });

  it('un administrador sin IA propia usa la de la casa; si carga la suya, usa la suya', async () => {
    const { repo, m } = armar(respuestaOk, ['isi']);
    expect((await enMundo('m-isi', () => m.generar(pedido))).salida.texto).toBe('de la casa');
    expect(await m.claveDeGoogle('m-isi')).toBe('clave-casa');
    repo.poner('isi');
    const m2 = armar(respuestaOk, ['isi']);
    m2.repo.poner('isi');
    expect((await enMundo('m-isi', () => m2.m.generar(pedido))).salida.texto).toBe('del jugador');
  });

  it('si el proveedor rechaza la key, se anota y el mundo queda pausado hasta que cargue otra', async () => {
    const { repo, m } = armar(async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => 'bad key' }));
    repo.poner('ana');
    await expect(enMundo('m-ana', () => m.generar(pedido))).rejects.toMatchObject({ codigo: 'invalida' });
    expect(repo.datos.get('ana')!.config.estado).toBe('invalida');
    await new Promise((r) => setTimeout(r, 0));
    // Pasó la vigencia del caché: la próxima lectura ve el estado nuevo.
    expect(await m.disponible('m-ana')).toBe(false);
  });

  it('sin crédito se anota pero no pausa; cuando vuelve a andar, el estado vuelve a ok', async () => {
    let falla = true;
    const { repo, m } = armar(async (u, i) => (falla ? { ok: false, status: 429, json: async () => ({}), text: async () => 'cuota' } : respuestaOk(u, i)));
    repo.poner('ana');
    await expect(enMundo('m-ana', () => m.generar(pedido))).rejects.toMatchObject({ codigo: 'sin-credito' });
    expect(repo.datos.get('ana')!.config.estado).toBe('sin-credito');
    expect(await m.disponible('m-ana')).toBe(true);
    falla = false;
    await enMundo('m-ana', () => m.generar(pedido));
    expect(repo.datos.get('ana')!.config.estado).toBe('ok');
  });

  it('una key guardada que ya no se puede abrir cuenta como inválida', async () => {
    const { repo, m } = armar();
    repo.poner('ana', { clave: null });
    expect(await m.disponible('m-ana')).toBe(false);
  });

  it('el proveedor compatible con una dirección interna no se llama', async () => {
    const { repo, m } = armar();
    repo.poner('ana', { proveedor: 'compatible', baseUrl: 'https://localhost/v1' });
    await expect(enMundo('m-ana', () => m.generar(pedido))).rejects.toThrow();
  });

  it('reconoce por el texto los errores de las librerías', () => {
    expect(codigoDeTexto('API key not valid. Please pass a valid API key.')).toBe('invalida');
    expect(codigoDeTexto('429 RESOURCE_EXHAUSTED: quota')).toBe('sin-credito');
    expect(codigoDeTexto('La IA no devolvió JSON')).toBeUndefined();
  });
});
