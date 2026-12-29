import { describe, expect, it } from 'vitest';
import { mesesDeCajaVista, progresoDelViaje, textoMeses } from './mapa.js';

const viaje = { salidaMs: 1000, llegadaMs: 3000 };

describe('lugares y caja', () => {
  it('el progreso del viaje va de 0 a 1 y no se pasa', () => {
    expect(progresoDelViaje(viaje, 0)).toBe(0);
    expect(progresoDelViaje(viaje, 2000)).toBe(0.5);
    expect(progresoDelViaje(viaje, 9000)).toBe(1);
    expect(progresoDelViaje(null, 5)).toBe(0.5);
  });

  it('meses de caja', () => {
    expect(mesesDeCajaVista(150_000, 26_000)).toBeCloseTo(5.77, 1);
    expect(mesesDeCajaVista(-5, 10)).toBe(0);
    expect(mesesDeCajaVista(10, 0)).toBeNull();
    expect(textoMeses(5.77)).toBe('5,8 meses');
    expect(textoMeses(0.4)).toBe('menos de un mes');
    expect(textoMeses(null)).toBe('sin gastos');
  });
});
