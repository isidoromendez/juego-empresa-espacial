import { describe, expect, it } from 'vitest';
import { PedidoComando, RespuestaComando, VERSION_API } from './comando.js';
import { nuevaIdempotencia } from './ulid.js';

const idem = nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(7));

describe('PedidoComando', () => {
  it('acepta un ping válido', () => {
    expect(PedidoComando.safeParse({ idempotencia: idem, versionApi: VERSION_API, cmd: { tipo: 'ping' } }).success).toBe(true);
  });

  it('rechaza un comando desconocido', () => {
    expect(PedidoComando.safeParse({ idempotencia: idem, versionApi: 1, cmd: { tipo: 'regalar-plata' } }).success).toBe(false);
  });

  it('rechaza una idempotencia que no es un ULID', () => {
    expect(PedidoComando.safeParse({ idempotencia: 'abc', versionApi: 1, cmd: { tipo: 'ping' } }).success).toBe(false);
  });

  it('rechaza una versión de API que no existe', () => {
    expect(PedidoComando.safeParse({ idempotencia: idem, versionApi: 2, cmd: { tipo: 'ping' } }).success).toBe(false);
  });

  it('rechaza campos que faltan', () => {
    expect(PedidoComando.safeParse({ versionApi: 1, cmd: { tipo: 'ping' } }).success).toBe(false);
  });
});

describe('RespuestaComando', () => {
  it('acepta un pong con fecha ISO', () => {
    expect(RespuestaComando.safeParse({ tipo: 'pong', uid: 'u1', ahora: '2026-12-12T22:00:00.000Z' }).success).toBe(true);
  });

  it('rechaza un pong con fecha inválida', () => {
    expect(RespuestaComando.safeParse({ tipo: 'pong', uid: 'u1', ahora: 'ayer' }).success).toBe(false);
  });
});
