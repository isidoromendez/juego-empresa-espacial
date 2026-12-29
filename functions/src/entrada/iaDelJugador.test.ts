import type { PedidoIA } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { ErrorDeIA } from '../juego/puertos/errorDeIA.js';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import type { RepositorioDeIA } from '../juego/puertos/repositorioDeIA.js';
import { guardarIADelJugador } from './iaDelJugador.js';

const guardar = (o: Partial<Extract<PedidoIA, { tipo: 'guardar' }>> = {}): PedidoIA => ({ tipo: 'guardar', proveedor: 'anthropic', modelo: 'claude-haiku-5-5', clave: 'sk-ant-secreta-9999', ...o });

function repo() {
  const guardados: unknown[] = [];
  const borrados: string[] = [];
  const r: RepositorioDeIA = { leer: async () => null, guardar: async (uid, d, ms) => { guardados.push({ uid, d, ms }); }, borrar: async (u) => { borrados.push(u); }, marcarEstado: async () => {} };
  return { r, guardados, borrados };
}
const ok: ModeloIA = { generar: async () => ({ salida: {} as never, uso: { modelo: 'm', tokensEntrada: 1, tokensSalida: 1, ms: 1 } }) };
const falla = (m: string): ModeloIA => ({ generar: async () => { throw new ErrorDeIA('invalida', m); } });

describe('cargar la IA del jugador', () => {
  it('prueba la key y, si anda, la guarda (devuelve solo los últimos 4)', async () => {
    const { r, guardados } = repo();
    const res = await guardarIADelJugador({ repo: r, ahora: () => 5, resolver: async () => [], modeloDePrueba: () => ok }, 'ana', guardar());
    expect(res).toEqual({ tipo: 'guardada', ultimos4: '9999' });
    expect(guardados).toEqual([{ uid: 'ana', d: { proveedor: 'anthropic', modelo: 'claude-haiku-5-5', clave: 'sk-ant-secreta-9999' }, ms: 5 }]);
  });

  it('si la prueba falla no guarda nada y el mensaje no repite la key', async () => {
    const { r, guardados } = repo();
    const e = await guardarIADelJugador({ repo: r, ahora: () => 1, resolver: async () => [], modeloDePrueba: () => falla('rechazó sk-ant-secreta-9999') }, 'ana', guardar()).catch((x: Error) => x);
    expect((e as Error).message).toContain('No se pudo probar');
    expect((e as Error).message).not.toContain('sk-ant-secreta-9999');
    expect(guardados).toEqual([]);
  });

  it('compatible: valida la dirección antes de probar y la guarda normalizada', async () => {
    const { r, guardados } = repo();
    await expect(guardarIADelJugador({ repo: r, ahora: () => 1, resolver: async () => ['10.0.0.1'], modeloDePrueba: () => ok }, 'ana', guardar({ proveedor: 'compatible', baseUrl: 'https://interna.ejemplo.com/v1' }))).rejects.toThrow('interna');
    await guardarIADelJugador({ repo: r, ahora: () => 1, resolver: async () => ['8.8.8.8'], modeloDePrueba: () => ok }, 'ana', guardar({ proveedor: 'compatible', baseUrl: 'https://openrouter.ai/api/v1/' }));
    expect((guardados[0] as { d: { baseUrl: string } }).d.baseUrl).toBe('https://openrouter.ai/api/v1');
  });

  it('borrar la IA borra la key', async () => {
    const { r, borrados } = repo();
    expect(await guardarIADelJugador({ repo: r, ahora: () => 1, resolver: async () => [] }, 'ana', { tipo: 'borrar' })).toEqual({ tipo: 'borrada' });
    expect(borrados).toEqual(['ana']);
  });
});
