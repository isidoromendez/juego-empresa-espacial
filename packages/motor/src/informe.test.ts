import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { LARGO_MAXIMO_DEL_INFORME, informeDespierto, publicarAviso } from './contratacion.js';
import { guardarInforme } from './informe.js';
import { ID_DEL_PRIMER_MIEMBRO, MIGRACIONES, RRHH_DEL_JUGADOR, VERSION_NUCLEO, guardable, migrar } from './nucleo.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const conCandidatos = (semilla = 7) => {
  const n = crearPartida({ semilla, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
  const l = avanzarMundo(publicarAviso(n, EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * 3_600_000).nucleo;
  // lo que hace el proveedor al dar de alta: el candidato decide cuánto pide
  return { ...l, mundo: { ...l.mundo, personas: Object.fromEntries(Object.entries(l.mundo.personas).map(([id, p]) => [id, p.candidatura ? { ...p, candidatura: { ...p.candidatura, sueldoPedido: 6_000 } } : p])) } };
};

describe('informe del candidato', () => {
  it('guardar no pisa un informe existente', () => {
    const n = conCandidatos();
    const c = Object.values(n.mundo.personas).find((p) => p.candidatura)!;
    const uno = guardarInforme(n, c.id, 'primero');
    expect(guardarInforme(uno, c.id, 'segundo').mundo.personas[c.id]!.candidatura!.informe).toBe('primero');
  });

  it('lo escribe un miembro de la empresa: se limpia, se acota y no se pisa; rechaza candidatos que no existen o vacíos', () => {
    const n = conCandidatos();
    const c = Object.values(n.mundo.personas).find((p) => p.candidatura)!;
    const r = informeDespierto(n, EMPRESA_DEL_JUGADOR, ID_DEL_PRIMER_MIEMBRO, c.id, `  Me pareció   claro y puntual. ${'a'.repeat(900)}`);
    expect(r.aplicada).toBe(true);
    const texto = r.nucleo.mundo.personas[c.id]!.candidatura!.informe!;
    expect(texto.startsWith('Me pareció claro y puntual.')).toBe(true);
    expect(texto.length).toBe(LARGO_MAXIMO_DEL_INFORME);
    expect(informeDespierto(r.nucleo, EMPRESA_DEL_JUGADOR, RRHH_DEL_JUGADOR.id, c.id, 'Otro informe distinto.').aplicada).toBe(false);
    expect(informeDespierto(n, EMPRESA_DEL_JUGADOR, ID_DEL_PRIMER_MIEMBRO, c.id, '  ').aplicada).toBe(false);
    expect(informeDespierto(n, EMPRESA_DEL_JUGADOR, ID_DEL_PRIMER_MIEMBRO, 'p-piloto', 'Un informe cualquiera.').aplicada).toBe(false);
    expect(informeDespierto(n, EMPRESA_DEL_JUGADOR, 'p-nadie', c.id, 'Un informe cualquiera.').aplicada).toBe(false);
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
