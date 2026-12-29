import { describe, expect, it } from 'vitest';
import { PESTANAS, PESTANA_INICIAL } from './pestanas.js';

describe('pestañas de la consola', () => {
  it('son tres, con Operaciones primera y como inicial', () => {
    expect(PESTANAS.map((p) => p.titulo)).toEqual(['Operaciones', 'Canales', 'Equipo']);
    expect(PESTANA_INICIAL).toBe('operaciones');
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
    expect(pestanaDeLaDireccion('?pestana=canales')).toBe('canales');
    expect(pestanaDeLaDireccion('?pestana=hoy')).toBe(PESTANA_INICIAL); // los avisos viejos que apuntaban a Hoy abren Operaciones
    expect(pestanaDeLaDireccion('?pestana=nada')).toBe(PESTANA_INICIAL);
    expect(pestanaDeLaDireccion('')).toBe(PESTANA_INICIAL);
  });
});
