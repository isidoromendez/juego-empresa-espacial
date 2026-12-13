import { describe, expect, it } from 'vitest';
import { migrar } from './nucleo.js';
import { crearPartida } from './partida.js';
import { proyectar } from './proyecciones.js';

const P = { semilla: 7, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'Astilleros del Plata', rubro: 'turismo espacial' };

describe('crearPartida', () => {
  it('arma la empresa del jugador con capital, nave alquilada y un piloto', () => {
    const n = crearPartida(P);
    const e = n.mundo.empresas['e-jugador']!;
    expect(e).toMatchObject({ nombre: 'Astilleros del Plata', rubro: 'turismo espacial', duenoUid: 'u1' });
    expect(e.finanzas.caja).toBe(150000);
    expect(e.finanzas.alquileres).toHaveLength(1);
    expect(n.mundo.activos['a-nave']).toMatchObject({ matricula: 'LN-CG-0001', empresaId: 'e-jugador' });
    expect(n.mundo.contadorMatriculas).toBe(1);
    expect(n.mundo.personas['p-piloto']!.empresaId).toBe('e-jugador');
  });

  it('suma empresas simuladas sin dueño', () => {
    const n = crearPartida(P);
    const simuladas = Object.values(n.mundo.empresas).filter((e) => e.duenoUid === null);
    expect(simuladas.length).toBe(2);
  });

  it('es determinístico: misma entrada, mismo mundo', () => {
    expect(crearPartida(P)).toEqual(crearPartida(P));
    expect(crearPartida({ ...P, semilla: 8 }).mundo.personas['p-piloto']!.rasgos).not.toEqual(crearPartida(P).mundo.personas['p-piloto']!.rasgos);
  });

  it('el rubro es libre', () => {
    expect(crearPartida({ ...P, rubro: 'cultivo en órbita' }).mundo.empresas['e-jugador']!.rubro).toBe('cultivo en órbita');
  });

  it('se puede proyectar sin filtrar lo oculto', () => {
    const texto = JSON.stringify(proyectar(crearPartida(P)));
    expect(texto).not.toMatch(/rasgos|defectos|cautela|confianza/);
  });
});

describe('Tomás Aguirre en el equipo', () => {
  it('la partida nueva lo tiene como gerente de operaciones de la empresa del jugador, con sueldo', () => {
    const n = crearPartida({ semilla: 2, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' });
    expect(n.mundo.personas['p-orbital']).toMatchObject({ nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones', empresaId: 'e-jugador' });
    expect(n.mundo.empresas['e-jugador']!.finanzas.sueldos.some((s) => s.id === 'p-orbital')).toBe(true);
  });

  it('la migración 3 → 4 lo pasa a un mundo viejo sin duplicarlo', () => {
    const n = crearPartida({ semilla: 2, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' });
    const e = n.mundo.empresas['e-jugador']!;
    const viejo = {
      ...n,
      mundo: {
        ...n.mundo,
        personas: { ...n.mundo.personas, 'p-orbital': { ...n.mundo.personas['p-orbital']!, empresaId: 'e-orbital', relaciones: { 'e-orbital': { confianza: 0.1, lealtad: 0.3, roces: 0 } } } },
        empresas: { ...n.mundo.empresas, 'e-jugador': { ...e, finanzas: { ...e.finanzas, sueldos: e.finanzas.sueldos.filter((s) => s.id !== 'p-orbital') } } },
      },
    };
    const r = migrar({ version: 3, nucleo: JSON.parse(JSON.stringify(viejo)) as unknown });
    expect(r.mundo.personas['p-orbital']!.empresaId).toBe('e-jugador');
    expect(r.mundo.empresas['e-jugador']!.finanzas.sueldos.filter((s) => s.id === 'p-orbital')).toHaveLength(1);
    expect(r.mundo.personas['p-orbital']!.relaciones['e-orbital']).toBeDefined();
  });
});
