import { describe, expect, it } from 'vitest';
import { MIN_ENTRE_APERTURAS_MS, tocaAbrir } from './apertura.js';

describe('tocaAbrir', () => {
  it('la primera vez siempre', () => expect(tocaAbrir(null, 5)).toBe(true));
  it('no repite antes del mínimo y sí después', () => {
    expect(tocaAbrir(1000, 1000 + MIN_ENTRE_APERTURAS_MS - 1)).toBe(false);
    expect(tocaAbrir(1000, 1000 + MIN_ENTRE_APERTURAS_MS)).toBe(true);
  });
});
