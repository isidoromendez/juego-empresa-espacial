import { describe, expect, it } from 'vitest';
import { ingresoDePruebaActivo } from './ingresoDePrueba.js';

describe('ingreso de prueba', () => {
  it('solo aparece con #prueba', () => {
    expect(ingresoDePruebaActivo('#prueba')).toBe(true);
    for (const h of ['', '#', '#diagnostico', '#Prueba', '#prueba2']) expect(ingresoDePruebaActivo(h)).toBe(false);
  });
});
