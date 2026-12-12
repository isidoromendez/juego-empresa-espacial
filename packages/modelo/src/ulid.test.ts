import { describe, expect, it } from 'vitest';
import { Ulid } from './comando.js';
import { nuevaIdempotencia } from './ulid.js';

const azar = (n: number) => new Uint8Array(10).fill(n);

describe('nuevaIdempotencia', () => {
  it('genera un ULID válido de 26 caracteres', () => {
    const id = nuevaIdempotencia(Date.UTC(2026, 11, 12), azar(200));
    expect(id).toHaveLength(26);
    expect(Ulid.safeParse(id).success).toBe(true);
  });

  it('es determinístico: mismos datos, mismo resultado', () => {
    expect(nuevaIdempotencia(1_000, azar(1))).toBe(nuevaIdempotencia(1_000, azar(1)));
  });

  it('ordena por tiempo', () => {
    expect(nuevaIdempotencia(1_000, azar(255)) < nuevaIdempotencia(1_001, azar(0))).toBe(true);
  });

  it('cambia con el azar', () => {
    expect(nuevaIdempotencia(1_000, azar(1))).not.toBe(nuevaIdempotencia(1_000, azar(2)));
  });

  it('el valor máximo sigue siendo un ULID válido', () => {
    expect(Ulid.safeParse(nuevaIdempotencia(2 ** 48 - 1, azar(255))).success).toBe(true);
  });

  it('rechaza tiempos fuera de rango y poco azar', () => {
    expect(() => nuevaIdempotencia(-1, azar(1))).toThrow(RangeError);
    expect(() => nuevaIdempotencia(2 ** 48, azar(1))).toThrow(RangeError);
    expect(() => nuevaIdempotencia(1.5, azar(1))).toThrow(RangeError);
    expect(() => nuevaIdempotencia(1, new Uint8Array(5))).toThrow(RangeError);
  });
});
