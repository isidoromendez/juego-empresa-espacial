import { PRESTAMO_INICIAL, impuestoDe } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { avanzarMundo, avanzarResumido, asegurarAgenda, proximoEventoDelMundo } from './mundo.js';
import { crearPartida } from './partida.js';
import { sinGerente } from './pruebas.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T00:00:00Z');
const MES = 31 * 24 * 3600 * 1000;
const partida = () => sinGerente(crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA }));
const caja = (n: ReturnType<typeof partida>) => n.mundo.empresas['e-jugador']!.finanzas.caja;

describe('mundo en marcha', () => {
  it('la partida nueva ya tiene agendados los pagos y el primer pedido del jugador, y no los de las simuladas', () => {
    const n = partida();
    expect(n.agenda).toHaveLength(3);
    expect(n.agenda.every((e) => (e.datos as { empresaId: string }).empresaId === 'e-jugador')).toBe(true);
    expect(proximoEventoDelMundo(n)).toBe(n.agenda[0]!.en);
  });

  it('un despertador vencido que nadie atendió sigue contando como pendiente, para que el segundo plano despierte al miembro', () => {
    const n = partida();
    const sinNada = { ...n, agenda: [] };
    expect(proximoEventoDelMundo(sinNada)).toBeNull();
    const conVencido = { ...n, agenda: [], mundo: { ...n.mundo, despertadores: { 'p-1': { empresaId: 'e-jugador', desdeMs: 1_000, hastaMs: 5_000 } } } };
    expect(proximoEventoDelMundo(conVencido)).toBe(5_000);
    const conAgenda = { ...conVencido, agenda: n.agenda };
    expect(proximoEventoDelMundo(conAgenda)).toBe(Math.min(5_000, n.agenda[0]!.en));
  });

  it('asegurarAgenda no duplica lo ya agendado', () => {
    const n = partida();
    expect(asegurarAgenda(n)).toBe(n);
  });

  it('el despertador diario por defecto le toca a quien lleva la empresa (el primer miembro), sea cual sea el nombre de su puesto', () => {
    const base = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
    const n = { ...base, mundo: { ...base.mundo, fase: undefined } } as typeof base;
    const conParte = asegurarAgenda(n);
    expect(conParte.agenda.some((e) => e.tipo === 'parte-del-miembro' && (e.datos as { personaId: string }).personaId === base.mundo.primerMiembroId)).toBe(true);
  });

  it('también durante la inducción (antes del primer envío) quien lleva la empresa tiene su despertador diario', () => {
    const base = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', induccion: true });
    expect(base.mundo.fase).toBe('induccion');
    expect(base.agenda.some((e) => e.tipo === 'parte-del-miembro')).toBe(true);
  });

  it('antes del primer pago no pasa nada; al pasarlo se descuenta', () => {
    const n = partida();
    expect(avanzarMundo(n, T0 + 1000).procesados).toBe(0);
    const r = avanzarMundo(n, T0 + 2 * MES);
    expect(r.procesados).toBeGreaterThanOrEqual(4);
    expect(caja(r.nucleo)).toBeLessThan(PRESTAMO_INICIAL);
    expect(r.salidas.some((s) => s.tipo === 'movimientos')).toBe(true);
  });

  it('avanzar de a tramos da lo mismo que de una vez', () => {
    const n = partida();
    const junto = avanzarMundo(n, T0 + 4 * MES).nucleo;
    const partes = avanzarMundo(avanzarMundo(n, T0 + MES).nucleo, T0 + 4 * MES).nucleo;
    expect(partes).toEqual(junto);
  });

  it('el resumido deja el mismo estado y un solo resumen por empresa', () => {
    const n = partida();
    const normal = avanzarMundo(n, T0 + 6 * MES);
    const r = avanzarResumido(n, T0 + 6 * MES);
    expect(r.nucleo).toEqual(normal.nucleo);
    expect(r.salidas).toHaveLength(1);
    expect(r.resumen).toHaveLength(1);
    expect(r.resumen[0]).toMatchObject({ empresaId: 'e-jugador', cajaBaja: false });
    expect(r.resumen[0]!.sueldos).toBeGreaterThan(0);
    expect(PRESTAMO_INICIAL - r.resumen[0]!.sueldos - r.resumen[0]!.alquileres - impuestoDe(r.resumen[0]!.alquileres, 0.1)).toBe(caja(r.nucleo));
  });

  it('un mundo creado antes de que existiera la agenda se repara al avanzar', () => {
    const n = { ...partida(), agenda: [] };
    expect(avanzarMundo(n, T0 + 2 * MES).procesados).toBeGreaterThan(0);
  });
});
