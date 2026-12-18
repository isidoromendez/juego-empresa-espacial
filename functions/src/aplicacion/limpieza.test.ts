import { describe, expect, it } from 'vitest';
import { GUARDAR_ANEXOS_DIAS, GUARDAR_SALIDA_DIAS, limpiezaDiaria } from './limpieza.js';

describe('limpieza diaria', () => {
  it('pasa los cortes de 30 y 90 días', async () => {
    const ahora = Date.parse('2027-03-01T00:00:00Z');
    let cortes: number[] = [];
    const r = await limpiezaDiaria({ limpiar: async (a, b) => ((cortes = [a, b]), { salida: 2, anexos: 3 }) }, ahora);
    expect(cortes).toEqual([ahora - GUARDAR_SALIDA_DIAS * 86_400_000, ahora - GUARDAR_ANEXOS_DIAS * 86_400_000]);
    expect(r).toEqual({ salida: 2, anexos: 3 });
  });
});
