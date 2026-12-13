import { describe, expect, it } from 'vitest';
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
