import { describe, expect, it } from 'vitest';
import { GUARDAR_ANEXOS_DIAS, GUARDAR_COMANDOS_DIAS, GUARDAR_EVENTOS_DIAS, GUARDAR_ACTIVIDAD_DIAS, GUARDAR_SALIDA_DIAS, limpiezaDiaria } from './limpieza.js';

describe('limpieza diaria', () => {
  it('pasa los cortes de 30, 90, 30 y 7 días', async () => {
    const ahora = Date.parse('2027-03-01T00:00:00Z');
    let cortes: unknown;
    const r = await limpiezaDiaria({ limpiar: async (c) => ((cortes = c), { salida: 2, anexos: 3, comandos: 4, eventos: 5, actividad: 6 }) }, ahora);
    expect(cortes).toEqual({ salidaMs: ahora - GUARDAR_SALIDA_DIAS * 86_400_000, anexosMs: ahora - GUARDAR_ANEXOS_DIAS * 86_400_000, comandosMs: ahora - GUARDAR_COMANDOS_DIAS * 86_400_000, eventosMs: ahora - GUARDAR_EVENTOS_DIAS * 86_400_000, actividadMs: ahora - GUARDAR_ACTIVIDAD_DIAS * 86_400_000 });
    expect(r).toEqual({ salida: 2, anexos: 3, comandos: 4, eventos: 5, actividad: 6 });
  });
});
