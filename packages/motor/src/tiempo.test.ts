import { describe, expect, it } from 'vitest';
import { aInstanteJuego, aInstanteReal, textoJuego } from './tiempo.js';

const ms = (iso: string) => Date.parse(iso);

describe('tiempo del juego', () => {
  it('suma 44 años conservando día y hora UTC', () => {
    expect(textoJuego(ms('2026-11-30T12:34:56.789Z'))).toBe('2070-11-30T12:34:56.789Z');
  });

  it('el 29 de febrero coincide: 2028 real → 2072 del juego', () => {
    expect(textoJuego(ms('2028-02-29T00:00:00.000Z'))).toBe('2072-02-29T00:00:00.000Z');
  });

  it('un año no bisiesto no tiene 29 de febrero en ninguno de los dos lados', () => {
    expect(textoJuego(ms('2027-02-28T23:59:59.999Z'))).toBe('2071-02-28T23:59:59.999Z');
    expect(textoJuego(ms('2027-03-01T00:00:00.000Z'))).toBe('2071-03-01T00:00:00.000Z');
  });

  it('los bisiestos coinciden en todos los años hasta el real 2055', () => {
    for (let real = 2026; real <= 2055; real++) {
      const bisiestoReal = new Date(Date.UTC(real, 1, 29)).getUTCMonth() === 1;
      const bisiestoJuego = new Date(Date.UTC(real + 44, 1, 29)).getUTCMonth() === 1;
      expect(bisiestoJuego).toBe(bisiestoReal);
    }
  });

  it('en el real 2056 (juego 2100, no bisiesto) el 29/2 pasa al 1/3', () => {
    expect(textoJuego(ms('2056-02-29T10:00:00.000Z'))).toBe('2100-03-01T10:00:00.000Z');
  });

  it('aInstanteReal invierte aInstanteJuego', () => {
    const t = ms('2026-12-12T23:23:59.000Z');
    expect(aInstanteReal(aInstanteJuego(t))).toBe(t);
    const bisiesto = ms('2028-02-29T06:00:00.000Z');
    expect(aInstanteReal(aInstanteJuego(bisiesto))).toBe(bisiesto);
  });

  it('rechaza instantes que no son números finitos', () => {
    expect(() => aInstanteJuego(Number.NaN)).toThrow(RangeError);
    expect(() => aInstanteReal(Infinity)).toThrow(RangeError);
  });
});
