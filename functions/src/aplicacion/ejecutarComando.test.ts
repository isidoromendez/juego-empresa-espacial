import { VERSION_API, nuevaIdempotencia } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import type { Reloj } from '../puertos/reloj.js';
import { ErrorDeComando, ejecutarComando } from './ejecutarComando.js';

const reloj: Reloj = { ahora: () => new Date('2026-12-12T22:00:00.000Z') };
const pedido = () => ({
  idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)),
  versionApi: VERSION_API,
  cmd: { tipo: 'ping' },
});

describe('ejecutarComando', () => {
  it('responde pong con el usuario y la hora del reloj', () => {
    expect(ejecutarComando('u1', pedido(), { reloj })).toEqual({ tipo: 'pong', uid: 'u1', ahora: '2026-12-12T22:00:00.000Z' });
  });

  it('rechaza si no hay usuario', () => {
    expect(() => ejecutarComando(undefined, pedido(), { reloj })).toThrow(ErrorDeComando);
    try {
      ejecutarComando(undefined, pedido(), { reloj });
    } catch (e) {
      expect((e as ErrorDeComando).codigo).toBe('no-autenticado');
    }
  });

  it('rechaza un pedido inválido', () => {
    for (const malo of [null, {}, { ...pedido(), cmd: { tipo: 'otro' } }, { ...pedido(), versionApi: 9 }]) {
      try {
        ejecutarComando('u1', malo, { reloj });
        expect.unreachable();
      } catch (e) {
        expect((e as ErrorDeComando).codigo).toBe('pedido-invalido');
      }
    }
  });

  it('es determinístico con el mismo reloj', () => {
    expect(ejecutarComando('u1', pedido(), { reloj })).toEqual(ejecutarComando('u1', pedido(), { reloj }));
  });
});
