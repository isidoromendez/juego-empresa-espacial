import { describe, expect, it } from 'vitest';
import { ingresoConCorreoActivo } from './ingresoConCorreo.js';

describe('ingreso de prueba', () => {
  it('solo aparece con #ingreso', () => {
    expect(ingresoConCorreoActivo('#ingreso')).toBe(true);
    for (const h of ['', '#', '#diagnostico', '#Ingreso', '#ingreso2']) expect(ingresoConCorreoActivo(h)).toBe(false);
  });
});
