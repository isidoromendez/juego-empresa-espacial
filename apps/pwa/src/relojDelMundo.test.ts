import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebase.js', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), onSnapshot: vi.fn() }));

import { ahoraDelMundo, fijarDesfaseDelMundo, fijarPlataforma } from './relojDelMundo.js';

afterEach(() => {
  fijarDesfaseDelMundo(0);
  fijarPlataforma(null);
});

describe('reloj del mundo', () => {
  it('sin desfase es la hora real', () => {
    expect(Math.abs(ahoraDelMundo() - Date.now())).toBeLessThan(50);
  });
  it('con desfase adelanta la hora', () => {
    fijarDesfaseDelMundo(3_600_000);
    expect(ahoraDelMundo() - Date.now()).toBeGreaterThanOrEqual(3_599_950);
  });
  it('un valor raro (negativo, NaN) cuenta como cero', () => {
    for (const v of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      fijarDesfaseDelMundo(v);
      expect(Math.abs(ahoraDelMundo() - Date.now())).toBeLessThan(50);
    }
  });
  it('una pausa terminada atrasa la hora del mundo', () => {
    fijarPlataforma({ estado: 'activa', pausaAcumuladaMs: 7_200_000 });
    expect(Date.now() - ahoraDelMundo()).toBeGreaterThanOrEqual(7_199_950);
  });
  it('con la plataforma detenida la hora del mundo queda quieta', () => {
    const t = Date.now() - 3_600_000;
    fijarPlataforma({ estado: 'detenida', pausaAcumuladaMs: 0, detenidaEnMs: t });
    expect(ahoraDelMundo()).toBe(t);
  });
  it('un estado raro cuenta como la hora real', () => {
    fijarPlataforma({ estado: 'rarisimo', pausaAcumuladaMs: -4 });
    expect(Math.abs(ahoraDelMundo() - Date.now())).toBeLessThan(50);
  });
});
