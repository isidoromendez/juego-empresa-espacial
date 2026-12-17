import { describe, expect, it } from 'vitest';
import { haceCuanto, leerNovedad, ordenarNovedades } from './partes.js';

const N = (id: string, prioridad: string, enMs: number) => leerNovedad(id, { prioridad, texto: `t${id}`, enMs, nombre: 'Tomás Aguirre' })!;

describe('partes del equipo', () => {
  it('lee una novedad y descarta lo que no tiene la forma esperada', () => {
    expect(leerNovedad('a', { prioridad: 'informativo', texto: 'Hola', enMs: 5, nombre: null })).toMatchObject({ id: 'a', texto: 'Hola', nombre: null });
    expect(leerNovedad('a', { prioridad: 'cualquiera', texto: 'Hola', enMs: 5 })).toBeNull();
    expect(leerNovedad('a', { prioridad: 'urgente', texto: '', enMs: 5 })).toBeNull();
    expect(leerNovedad('a', { prioridad: 'urgente', texto: 'x', enMs: 'ayer' })).toBeNull();
  });

  it('arriba lo que pide atención, por urgencia; abajo los partes, del más nuevo al más viejo', () => {
    const orden = ordenarNovedades([N('p-viejo', 'informativo', 1), N('p-nuevo', 'informativo', 9), N('consulta', 'decision', 5), N('emergencia', 'emergencia', 2), N('urgente', 'urgente', 8)]);
    expect(orden.map((x) => x.id)).toEqual(['emergencia', 'urgente', 'consulta', 'p-nuevo', 'p-viejo']);
  });

  it('dice hace cuánto pasó', () => {
    const AHORA = 10 * 86_400_000;
    expect(haceCuanto(AHORA - 10_000, AHORA)).toBe('recién');
    expect(haceCuanto(AHORA - 5 * 60_000, AHORA)).toBe('hace 5 min');
    expect(haceCuanto(AHORA - 3 * 3_600_000, AHORA)).toBe('hace 3 h');
    expect(haceCuanto(AHORA - 86_400_000, AHORA)).toBe('hace 1 día');
    expect(haceCuanto(AHORA - 3 * 86_400_000, AHORA)).toBe('hace 3 días');
  });
});
