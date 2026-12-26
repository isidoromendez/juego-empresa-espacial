import { describe, expect, it } from 'vitest';
import { NOMBRE_MAX, ZONA_MAX, perfilInicial } from './perfil.js';

describe('perfilInicial', () => {
  it('usa el nombre de la cuenta de Google', () => {
    expect(perfilInicial({ displayName: ' Isidoro Méndez ', email: 'a@b.com' }, 'America/Argentina/Buenos_Aires')).toEqual({
      nombre: 'Isidoro Méndez',
      zonaHoraria: 'America/Argentina/Buenos_Aires',
    });
  });

  it('sin nombre usa lo anterior a la arroba del mail', () => {
    expect(perfilInicial({ displayName: null, email: 'jugador@example.com' }, 'UTC').nombre).toBe('jugador');
    expect(perfilInicial({ displayName: '  ', email: 'jugador@example.com' }, 'UTC').nombre).toBe('jugador');
  });

  it('sin nombre ni mail usa "Dueño"', () => {
    expect(perfilInicial({ displayName: null, email: null }, 'UTC').nombre).toBe('Dueño');
  });

  it('sin zona horaria usa UTC', () => {
    expect(perfilInicial({ displayName: 'A', email: null }, undefined).zonaHoraria).toBe('UTC');
    expect(perfilInicial({ displayName: 'A', email: null }, '  ').zonaHoraria).toBe('UTC');
  });

  it('respeta los largos máximos que exigen las reglas de Firestore', () => {
    const p = perfilInicial({ displayName: 'x'.repeat(500), email: null }, 'z'.repeat(500));
    expect(p.nombre).toHaveLength(NOMBRE_MAX);
    expect(p.zonaHoraria).toHaveLength(ZONA_MAX);
  });

  it('solo devuelve los campos que las reglas permiten crear', () => {
    expect(Object.keys(perfilInicial({ displayName: 'A', email: null }, 'UTC')).sort()).toEqual(['nombre', 'zonaHoraria']);
  });
});
