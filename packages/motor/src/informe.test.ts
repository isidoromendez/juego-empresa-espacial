import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { publicarAviso } from './contratacion.js';
import { guardarInforme, hechosDelInforme, informeBase } from './informe.js';
import { MIGRACIONES, RRHH_DEL_JUGADOR, VERSION_NUCLEO, guardable, migrar } from './nucleo.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const conCandidatos = (semilla = 7) => {
  const n = crearPartida({ semilla, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
  const l = avanzarMundo(publicarAviso(n, EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * 3_600_000).nucleo;
  // lo que hace el proveedor al dar de alta: el candidato decide cuánto pide
  return { ...l, mundo: { ...l.mundo, personas: Object.fromEntries(Object.entries(l.mundo.personas).map(([id, p]) => [id, p.candidatura ? { ...p, candidatura: { ...p.candidatura, sueldoPedido: 6_000 } } : p])) } };
};

describe('informe de RRHH', () => {
  it('junta los hechos del candidato y lo que se vio en la entrevista, sin opinar', () => {
    const n = conCandidatos();
    const c = Object.values(n.mundo.personas).find((p) => p.candidatura)!;
    const h = hechosDelInforme(n, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id, 'Llegó tarde a la entrevista.');
    expect(h).toEqual({ candidato: c.nombre, puesto: c.puesto, sueldoPedido: c.candidatura!.sueldoPedido, entrevista: 'Llegó tarde a la entrevista.' });
    expect(hechosDelInforme(n, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id).entrevista).toBeNull();
  });

  it('el informe base solo cuenta los datos y no emite opinión; guardar no pisa un informe existente', () => {
    const n = conCandidatos();
    const c = Object.values(n.mundo.personas).find((p) => p.candidatura)!;
    const h = hechosDelInforme(n, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id, 'Llegó tarde.');
    expect(informeBase(h)).toContain(c.nombre);
    expect(informeBase(h)).not.toContain('Llegó tarde');
    const uno = guardarInforme(n, c.id, 'primero');
    expect(guardarInforme(uno, c.id, 'segundo').mundo.personas[c.id]!.candidatura!.informe).toBe('primero');
  });

  it('rechaza candidatos inexistentes o de otra empresa', () => {
    const n = conCandidatos();
    expect(() => hechosDelInforme(n, EMPRESA_DEL_JUGADOR, 'p-piloto', RRHH_DEL_JUGADOR.id)).toThrow();
    expect(() => hechosDelInforme(n, 'e-orbital', 'p-c-av-1-1', RRHH_DEL_JUGADOR.id)).toThrow();
  });
});

describe('migración 2 → 3', () => {
  it('suma a Marina Soler con su sueldo a un mundo viejo, sin perder nada y sin duplicarla', () => {
    const nuevo = crearPartida({ semilla: 3, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
    const sinRrhh = Object.fromEntries(Object.entries(nuevo.mundo.personas).filter(([id]) => id !== RRHH_DEL_JUGADOR.id));
    const empresa = nuevo.mundo.empresas[EMPRESA_DEL_JUGADOR]!;
    const viejo = { ...nuevo, mundo: { ...nuevo.mundo, personas: sinRrhh, empresas: { ...nuevo.mundo.empresas, [EMPRESA_DEL_JUGADOR]: { ...empresa, finanzas: { ...empresa.finanzas, sueldos: empresa.finanzas.sueldos.filter((s) => s.id !== RRHH_DEL_JUGADOR.id) } } } } };
    const r = migrar({ version: 2, nucleo: JSON.parse(JSON.stringify(viejo)) as unknown });
    expect(r.mundo.personas[RRHH_DEL_JUGADOR.id]).toMatchObject({ nombre: 'Marina Soler', empresaId: EMPRESA_DEL_JUGADOR });
    expect(r.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.sueldos.map((s) => s.id)).toContain(RRHH_DEL_JUGADOR.id);
    expect(r.mundo.personas['p-piloto']).toEqual(nuevo.mundo.personas['p-piloto']);
    expect(migrar(JSON.parse(JSON.stringify(guardable(r))) as unknown)).toEqual(r); // ya migrado: no cambia
    expect(MIGRACIONES[2]).toBeDefined();
    expect(VERSION_NUCLEO).toBeGreaterThanOrEqual(3);
  });
});
