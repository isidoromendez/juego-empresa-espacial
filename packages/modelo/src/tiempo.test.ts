import { describe, expect, it } from 'vitest';
import { textoFechaJuego } from './tiempo.js';

describe('fecha del juego', () => {
  it('suma 44 años y se muestra en UTC', () => {
    expect(textoFechaJuego(Date.parse('2026-12-12T22:05:00Z'))).toBe('12/12/2070 22:05 UTC');
  });
});
