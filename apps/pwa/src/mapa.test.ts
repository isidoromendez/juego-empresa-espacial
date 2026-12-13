import { describe, expect, it } from 'vitest';
import { MAPA, mesesDeCajaVista, posicionEnMapa, progresoDelViaje, textoMeses } from './mapa.js';

const viaje = { salidaMs: 1000, llegadaMs: 3000 };

describe('mapa', () => {
  it('el progreso del viaje va de 0 a 1 y no se pasa', () => {
    expect(progresoDelViaje(viaje, 0)).toBe(0);
    expect(progresoDelViaje(viaje, 2000)).toBe(0.5);
    expect(progresoDelViaje(viaje, 9000)).toBe(1);
    expect(progresoDelViaje(null, 5)).toBe(0.5);
  });

  it('en tránsito la nave va de la Tierra a la Luna, con un arco', () => {
    const sale = posicionEnMapa('transito', viaje, 1000);
    const medio = posicionEnMapa('transito', viaje, 2000);
    const llega = posicionEnMapa('transito', viaje, 3000);
    expect(sale.x).toBeLessThan(medio.x);
    expect(medio.x).toBeLessThan(llega.x);
    expect(medio.y).toBeLessThan(sale.y);
    expect(llega.y).toBeCloseTo(MAPA.tierra.y, 5);
  });

  it('cada lugar cae cerca de su cuerpo', () => {
    expect(posicionEnMapa('tierra', null, 0).x).toBe(MAPA.tierra.x);
    expect(posicionEnMapa('luna', null, 0).x).toBe(MAPA.luna.x);
    expect(posicionEnMapa('orbita-lunar', null, 0).x).toBeLessThan(MAPA.luna.x);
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
