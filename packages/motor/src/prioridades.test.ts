import { describe, expect, it } from 'vitest';
import { ordenDePrioridad, prioridadDe } from './prioridades.js';

describe('escala de prioridades', () => {
  it('manda la que propone quien avisa, si es válida', () => {
    expect(prioridadDe('consulta-de-miembro', { prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' })).toBe('emergencia');
    expect(prioridadDe('consulta-de-miembro', { prioridad: 'emergencia' })).toBe('urgente'); // sin motivo verdadero, se frena
    expect(prioridadDe('consulta-de-miembro', { prioridad: 'emergencia', emergenciaPor: 'caja-en-cero' })).toBe('urgente'); // la caja en cero es urgente, no emergencia
    expect(prioridadDe('consulta-de-miembro', { prioridad: 'emergencia', emergenciaPor: 'por-las-dudas' })).toBe('urgente');
    expect(prioridadDe('resolvio-un-miembro', { prioridad: 'urgente' })).toBe('urgente');
  });
  it('si no propone una válida, la del tipo; lo desconocido es informativo', () => {
    expect(prioridadDe('caja-baja')).toBe('urgente');
    expect(prioridadDe('consulta-de-miembro', { prioridad: 'altísima' })).toBe('decision');
    expect(prioridadDe('parte-de-miembro', null)).toBe('informativo');
    expect(prioridadDe('algo-nuevo')).toBe('informativo');
  });
  it('ordena de más a menos urgente', () => {
    expect(['informativo', 'emergencia', 'decision', 'urgente'].map((x) => x as never).sort((a, b) => ordenDePrioridad(a) - ordenDePrioridad(b))).toEqual(['emergencia', 'urgente', 'decision', 'informativo']);
  });
});
