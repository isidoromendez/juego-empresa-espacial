import { describe, expect, it } from 'vitest';
import { plantillaDesdeIA, plantillaGenerica, plantillaManual } from './plantillas.js';

const nombres = { trabajo: 'Visita', trabajos: 'Visitas', activo: 'Cápsula', activos: 'Cápsulas' };

describe('plantillas de rubro', () => {
  it('las tres hechas a mano se reconocen sin tildes ni mayúsculas', () => {
    expect(plantillaManual('Logística')?.nombres.trabajos).toBe('viajes');
    expect(plantillaManual('  TALLER Y ASTILLERO ')?.modulos).toContain('grilla-de-bahias');
    expect(plantillaManual('Minería lunar')?.origen).toBe('manual');
    expect(plantillaManual('turismo orbital')).toBeNull();
  });

  it('lo de la IA se limpia: minúsculas y módulos solo del catálogo, sin repetidos', () => {
    const p = plantillaDesdeIA('turismo orbital', { nombres, modulos: ['trayectoria', 'hologramas', 'trayectoria', 'telemetria'], tiposDeTrabajo: ['Vuelo corto', 'x'] });
    expect(p).toMatchObject({ origen: 'ia', modulos: ['trayectoria', 'telemetria'], nombres: { trabajo: 'visita', activos: 'cápsulas' }, tiposDeTrabajo: ['vuelo corto'] });
  });

  it('si no queda ningún módulo válido o falta un nombre, no sirve', () => {
    expect(plantillaDesdeIA('x', { nombres, modulos: ['hologramas'], tiposDeTrabajo: ['a b'] })).toBeNull();
    expect(plantillaDesdeIA('x', { nombres: { ...nombres, activo: '' }, modulos: ['cartera'], tiposDeTrabajo: ['a b'] })).toBeNull();
  });

  it('la genérica existe y es del respaldo', () => {
    expect(plantillaGenerica('lo que sea')).toMatchObject({ origen: 'respaldo', rubro: 'lo que sea' });
  });
});
