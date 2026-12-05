import { describe, expect, it } from 'vitest';
import { NOMBRE_DEL_JUEGO } from './index.js';

describe('motor', () => {
  it('expone el nombre del juego', () => {
    expect(NOMBRE_DEL_JUEGO).toBe('Light Delay');
  });
});
