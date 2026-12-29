import { describe, expect, it } from 'vitest';
import { deudaPorNombre } from './accionesDelMundo.js';

const una = [{ id: 'acu:prestamo-inicial:e-jugador' }];
const dos = [...una, { id: 'acu:prestamo:e-jugador:99:200000' }];

describe('deudaPorNombre: el id de la deuda dicho a medias', () => {
  it('el id exacto queda igual', () => expect(deudaPorNombre(una, 'acu:prestamo-inicial:e-jugador')).toBe('acu:prestamo-inicial:e-jugador'));
  it('un nombre acortado que identifica una sola deuda es esa', () => expect(deudaPorNombre(una, 'prestamo-inicial')).toBe('acu:prestamo-inicial:e-jugador'));
  it('sin id y con una sola deuda, es esa', () => expect(deudaPorNombre(una, '')).toBe('acu:prestamo-inicial:e-jugador'));
  it('si es ambiguo no adivina: queda tal cual y el motor lo rechaza', () => {
    expect(deudaPorNombre(dos, 'prestamo')).toBe('prestamo');
    expect(deudaPorNombre(dos, '')).toBe('');
  });
});
