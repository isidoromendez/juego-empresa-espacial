import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { publicarAviso } from './contratacion.js';
import { AGUDEZA_PARA_NOTAR, PISTAS, agudezaDeRRHH, guardarInforme, hechosDelInforme, informeBase } from './informe.js';
import { MIGRACIONES, RRHH_DEL_JUGADOR, VERSION_NUCLEO, guardable, migrar } from './nucleo.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const conCandidatos = (semilla = 7) => {
  const n = crearPartida({ semilla, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
  return avanzarMundo(publicarAviso(n, EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * 3_600_000).nucleo;
};

describe('informe de RRHH', () => {
  it('Marina Soler es buena en lo suyo: capta el defecto del candidato que lo tenga', () => {
    const n = conCandidatos();
    expect(agudezaDeRRHH(n.mundo.personas[RRHH_DEL_JUGADOR.id]!)).toBeGreaterThanOrEqual(AGUDEZA_PARA_NOTAR);
    const cs = Object.values(n.mundo.personas).filter((p) => p.candidatura);
    for (const c of cs) {
      const h = hechosDelInforme(n, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id);
      expect(h.pista).toBe(c.defectos.length ? PISTAS[c.defectos[0]!] : null);
    }
    expect(cs.some((c) => c.defectos.length > 0)).toBe(true);
  });

  it('una RRHH poco aguda no nota nada', () => {
    const n = conCandidatos();
    const torpe = { ...n, mundo: { ...n.mundo, personas: { ...n.mundo.personas, [RRHH_DEL_JUGADOR.id]: { ...n.mundo.personas[RRHH_DEL_JUGADOR.id]!, rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.2, disciplina: 0.3 } } } } };
    for (const c of Object.values(torpe.mundo.personas).filter((p) => p.candidatura)) {
      expect(hechosDelInforme(torpe, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id).pista).toBeNull();
    }
  });

  it('la plantilla incluye la pista, y guardar no pisa un informe existente', () => {
    const n = conCandidatos();
    const c = Object.values(n.mundo.personas).find((p) => p.candidatura && p.defectos.length)!;
    const h = hechosDelInforme(n, EMPRESA_DEL_JUGADOR, c.id, RRHH_DEL_JUGADOR.id);
    expect(informeBase(h)).toContain(h.pista!);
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
    const nuevo = crearPartida({ semilla: 3, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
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
