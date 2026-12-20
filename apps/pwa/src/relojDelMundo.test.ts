import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebase.js', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), onSnapshot: vi.fn() }));

import { ahoraDelMundo, fijarDesfaseDelMundo } from './relojDelMundo.js';

afterEach(() => fijarDesfaseDelMundo(0));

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
});
