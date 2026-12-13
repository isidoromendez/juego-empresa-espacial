import { describe, expect, it } from 'vitest';
import { PESTANAS, PESTANA_INICIAL } from './pestanas.js';

describe('pestañas de la consola', () => {
  it('son cuatro y están en el orden de la consola', () => {
    expect(PESTANAS.map((p) => p.titulo)).toEqual(['Hoy', 'Canales', 'Operaciones', 'Equipo']);
  });

  it('los ids son únicos y la inicial existe', () => {
    const ids = PESTANAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(PESTANA_INICIAL);
  });
});

describe('pestanaDeLaDireccion', () => {
  it('abre la pestaña que pide la dirección y, si no, la inicial', async () => {
    const { pestanaDeLaDireccion, PESTANA_INICIAL } = await import('./pestanas.js');
    expect(pestanaDeLaDireccion('?pestana=operaciones')).toBe('operaciones');
    expect(pestanaDeLaDireccion('?pestana=nada')).toBe(PESTANA_INICIAL);
    expect(pestanaDeLaDireccion('')).toBe(PESTANA_INICIAL);
  });
});
