import { PRESTAMO_INICIAL } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { migrar } from './nucleo.js';
import { CLIENTES_DE_PRUEBA } from './equipoDePrueba.js';
import { crearPartida } from './partida.js';
import { proyectar } from './proyecciones.js';
import { NOMBRE_PENDIENTE } from './contratacion.js';
import { PUESTOS_DEL_PRIMER_MIEMBRO } from './nucleo.js';
import { EQUIPO_DE_PRUEBA, GERENTE_DE_PRUEBA } from './equipoDePrueba.js';

const P = { semilla: 7, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'Astilleros del Plata', rubro: 'turismo espacial' };

describe('crearPartida', () => {
  it('arma la empresa del jugador con capital, nave alquilada y un piloto', () => {
    const n = crearPartida({ ...P, equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA });
    const e = n.mundo.empresas['e-jugador']!;
    expect(e).toMatchObject({ nombre: 'Astilleros del Plata', rubro: 'turismo espacial', duenoUid: 'u1' });
    expect(e.finanzas.caja).toBe(PRESTAMO_INICIAL);
    expect(e.finanzas.alquileres).toHaveLength(1);
    expect(n.mundo.activos['a-nave']).toMatchObject({ matricula: 'LN-CG-0001', empresaId: 'e-jugador' });
    expect(n.mundo.contadorMatriculas).toBe(1);
    expect(n.mundo.personas['p-piloto']!.empresaId).toBe('e-jugador');
  });

  it('suma empresas simuladas sin dueño', () => {
    const n = crearPartida({ ...P, clientes: CLIENTES_DE_PRUEBA });
    const simuladas = Object.values(n.mundo.empresas).filter((e) => e.duenoUid === null);
    expect(simuladas.length).toBe(2);
  });

  it('es determinístico: misma entrada, mismo mundo', () => {
    expect(crearPartida(P)).toEqual(crearPartida(P));
  });

  it('el rubro es libre', () => {
    expect(crearPartida({ ...P, rubro: 'cultivo en órbita', equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA }).mundo.empresas['e-jugador']!.rubro).toBe('cultivo en órbita');
  });

  it('se puede proyectar sin filtrar lo oculto', () => {
    const texto = JSON.stringify(proyectar(crearPartida(P)));
    expect(texto).not.toMatch(/rasgos|defectos|cautela|confianza/);
  });
});

describe('Tomás Aguirre en el equipo', () => {
  it('la partida nueva lo tiene como gerente de operaciones de la empresa del jugador, con sueldo', () => {
    const n = crearPartida({ semilla: 2, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA });
    expect(n.mundo.personas['p-orbital']).toMatchObject({ nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones', empresaId: 'e-jugador' });
    expect(n.mundo.empresas['e-jugador']!.finanzas.sueldos.some((s) => s.id === 'p-orbital')).toBe(true);
  });

  it('la migración 3 → 4 lo pasa a un mundo viejo sin duplicarlo', () => {
    const n = crearPartida({ semilla: 2, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA });
    const e = n.mundo.empresas['e-jugador']!;
    const viejo = {
      ...n,
      mundo: {
        ...n.mundo,
        personas: { ...n.mundo.personas, 'p-orbital': { ...n.mundo.personas['p-orbital']!, empresaId: 'e-orbital', rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5 }, defectos: [], relaciones: { 'e-orbital': { confianza: 0.1, lealtad: 0.3, roces: 0 } } } },
        empresas: { ...n.mundo.empresas, 'e-jugador': { ...e, finanzas: { ...e.finanzas, sueldos: e.finanzas.sueldos.filter((s) => s.id !== 'p-orbital') } } },
      },
    };
    const r = migrar({ version: 3, nucleo: JSON.parse(JSON.stringify(viejo)) as unknown });
    expect(r.mundo.personas['p-orbital']!.empresaId).toBe('e-jugador');
    expect(r.mundo.empresas['e-jugador']!.finanzas.sueldos.filter((s) => s.id === 'p-orbital')).toHaveLength(1);
    // Lo que traía de rasgos y relaciones pasa a ser pedido de alta (v4 → v5): el proveedor decide si ya la tiene.
    expect(JSON.stringify(r.mundo)).not.toMatch(/"rasgos":\{"cautela".*"personas"/);
    expect(r.mundo.altasPendientes?.filter((a) => a.personaId === 'p-orbital').map((a) => a.trataCon).sort()).toEqual(['e-jugador', 'e-orbital']);
  });
});

describe('las personas las crea el proveedor', () => {
  it('la empresa nueva empieza solo con RRHH, que nace del motor de miembros: sin nombre ni rasgos escritos, con puesto, empresa y rubro para que el proveedor lo cree', () => {
    const n = crearPartida({ semilla: 3, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'Astilleros', rubro: 'cultivo en órbita' });
    const delJugador = Object.values(n.mundo.personas).filter((p) => p.empresaId === 'e-jugador');
    expect(delJugador.map((p) => p.id)).toEqual(['p-1']);
    expect(delJugador[0]).toMatchObject({ nombre: NOMBRE_PENDIENTE, puesto: expect.stringMatching(new RegExp(PUESTOS_DEL_PRIMER_MIEMBRO.join('|'))) });
    const alta = (n.mundo.altasPendientes ?? []).find((a) => a.personaId === 'p-1')!;
    expect(alta.nombre).toBeUndefined();
    expect(alta.rasgos).toBeUndefined();
    expect(alta.perfil).toMatchObject({ puesto: delJugador[0]!.puesto, empresa: 'Astilleros', rubro: 'cultivo en órbita' });
    expect(n.mundo.empresas['e-jugador']!.finanzas.sueldos.map((s) => s.id)).toEqual(['p-1']);
  });

  it('el cargo del primer miembro se sortea entre los de apoyo: no siempre sale el mismo y con la misma semilla sale igual', () => {
    const puesto = (semilla: number) => Object.values(crearPartida({ semilla, ahoraMs: 0, duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' }).mundo.personas).find((p) => p.id === 'p-1')!.puesto;
    const salidos = new Set(Array.from({ length: 40 }, (_, i) => puesto(i + 1)));
    expect(salidos.size).toBeGreaterThan(3);
    for (const p of salidos) expect(PUESTOS_DEL_PRIMER_MIEMBRO).toContain(p);
    expect(puesto(7)).toBe(puesto(7));
  });

  it('la partida no sortea rasgos ni relaciones: pide altas, sin rasgos escritos para nadie', () => {
    const n = crearPartida({ semilla: 3, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA });
    for (const p of Object.values(n.mundo.personas)) {
      expect(p).not.toHaveProperty('rasgos');
      expect(p).not.toHaveProperty('defectos');
      expect(p).not.toHaveProperty('relaciones');
    }
    const altas = n.mundo.altasPendientes ?? [];
    expect(altas.map((a) => a.personaId).sort()).toEqual(Object.keys(n.mundo.personas).sort());
    expect(altas.filter((a) => a.rasgos)).toEqual([]);
  });

  it('los miembros de la empresa del jugador nacen con lo que les importa por su puesto; los de otras empresas, no', () => {
    const n = crearPartida({ semilla: 3, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA });
    const altas = n.mundo.altasPendientes ?? [];
    const delJugador = altas.filter((a) => n.mundo.personas[a.personaId]?.empresaId === 'e-jugador');
    expect(delJugador.length).toBeGreaterThan(0);
    for (const a of delJugador) expect(a.area).toContain(n.mundo.personas[a.personaId]!.puesto);
    for (const a of altas.filter((x) => n.mundo.personas[x.personaId]?.empresaId !== 'e-jugador')) expect(a.area).toBeUndefined();
  });

  it('la migración 4 → 5 saca rasgos, defectos, relaciones, memorias e historiales y los deja como altas pendientes', () => {
    const viejo = { version: 4, nucleo: { mundo: { personas: { 'p-x': { id: 'p-x', nombre: 'X', rasgos: { cautela: 0.1, ambicion: 0.2, empatia: 0.3, disciplina: 0.4 }, defectos: ['impuntual'], relaciones: { 'e-jugador': { confianza: 0.1, lealtad: 0.3, roces: 0 } } } }, memorias: { 'p-x': {} }, historiales: { 'p-x': {} } }, agenda: [] } };
    const r = migrar(viejo);
    expect(r.mundo.personas['p-x']).toEqual({ id: 'p-x', nombre: 'X' });
    expect(r.mundo).not.toHaveProperty('memorias');
    expect(r.mundo).not.toHaveProperty('historiales');
    expect(r.mundo.altasPendientes).toEqual([{ personaId: 'p-x', nombre: 'X', rasgos: { cautela: 0.1, ambicion: 0.2, empatia: 0.3, disciplina: 0.4 }, defectos: ['impuntual'], trataCon: 'e-jugador' }]);
  });
});

describe('primera sesión (inducción)', () => {
  const ahora = Date.parse('2026-12-12T00:00:00Z');
  const nueva = () => crearPartida({ semilla: 4, ahoraMs: ahora, duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', induccion: true, equipoInicial: [GERENTE_DE_PRUEBA], clientes: CLIENTES_DE_PRUEBA });

  it('arranca sin piloto, con Marina y Tomás, y el primer pedido sale de una necesidad al minuto, con una semana para decidir', async () => {
    const { avanzarMundo } = await import('./mundo.js');
    const { pedidosDe } = await import('./pedidos.js');
    const n = nueva();
    expect(n.mundo.fase).toBe('induccion');
    expect(n.mundo.personas['p-piloto']).toBeUndefined();
    expect(n.mundo.personas['p-1']).toBeDefined();
    const r = avanzarMundo(n, ahora + 2 * 60_000).nucleo;
    const p = Object.values(pedidosDe(r.mundo));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ estado: 'abierto', clienteId: 'e-selene', bien: 'víveres y repuestos' });
    expect(p[0]!.venceMs - ahora).toBeGreaterThan(6 * 86_400_000);
  });

  it('los candidatos llegan en minutos y, al salir el primer envío, se acaba la inducción', async () => {
    const { avanzarMundo } = await import('./mundo.js');
    const { publicarAviso, contratar } = await import('./contratacion.js');
    const { aceptarPedido, pedidosDe } = await import('./pedidos.js');
    let n = avanzarMundo(nueva(), ahora + 2 * 60_000).nucleo;
    n = publicarAviso(n, 'e-jugador', 'Piloto', ahora + 2 * 60_000).nucleo;
    n = avanzarMundo(n, ahora + 12 * 60_000).nucleo; // 10 minutos después ya llegaron los 3
    const cand = Object.values(n.mundo.personas).filter((x) => x.candidatura);
    expect(cand).toHaveLength(3);
    n = { ...n, mundo: { ...n.mundo, personas: { ...n.mundo.personas, [cand[0]!.id]: { ...cand[0]!, candidatura: { ...cand[0]!.candidatura!, sueldoPedido: 6_000 } } } } };
    n = contratar(n, 'e-jugador', cand[0]!.id).nucleo;
    const pedido = Object.values(pedidosDe(n.mundo))[0]!;
    const r = aceptarPedido(n, 'e-jugador', pedido.id, 'a-nave', cand[0]!.id, ahora + 12 * 60_000);
    expect(r.nucleo.mundo.fase).toBeUndefined();
  });
});
