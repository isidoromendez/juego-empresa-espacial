import { describe, expect, it } from 'vitest';
import { agendar, avanzar, estadoInicial } from './agenda.js';
import {
  CIERRE_DE_MES,
  PARAMETROS_ECONOMIA as P,
  aceptarRescate,
  cobrar,
  eventoCierreDeMes,
  finanzasIniciales,
  gastoMensual,
  manejadorCierreDeMes,
  mesesDeCaja,
  necesitaRescate,
  pagarMes,
  proximoInicioDeMes,
  sueldoPorPuesto,
  type Finanzas,
} from './economia.js';
import { textoJuego } from './tiempo.js';

/** Empresa de arranque: 1 empleado común, 2 seniors (capitán y jefa) y la nave chica alquilada. */
function empresa(): Finanzas {
  return {
    ...finanzasIniciales(),
    sueldos: [
      { id: 'asistente', mensual: sueldoPorPuesto('comun') },
      { id: 'capitan', mensual: sueldoPorPuesto('senior') },
      { id: 'jefa', mensual: sueldoPorPuesto('senior') },
    ],
    alquileres: [{ id: 'nave', mensual: P.alquilerNaveChica }],
  };
}

describe('economía', () => {
  it('con 150.000 de capital y ~46.000 de gasto mensual la caja dura ~3 meses', () => {
    const f = empresa();
    expect(f.caja).toBe(150_000);
    expect(gastoMensual(f)).toBe(46_000);
    expect(mesesDeCaja(f)).toBeGreaterThan(3);
    expect(mesesDeCaja(f)).toBeLessThan(3.5);
    let actual = f;
    for (let mes = 1; mes <= 3; mes++) actual = pagarMes(actual).finanzas;
    expect(actual.caja).toBe(12_000);
    expect(necesitaRescate(actual)).toBe(true);
    expect(pagarMes(actual).finanzas.caja).toBeLessThan(0);
  });

  it('pagar el mes deja los movimientos de sueldos y alquileres', () => {
    const r = pagarMes(empresa());
    expect(r.movimientos).toEqual([
      { concepto: 'sueldos', monto: -26_000 },
      { concepto: 'alquileres', monto: -20_000 },
    ]);
  });

  it('cobrar un envío descuenta el impuesto automático (10 % propuesto)', () => {
    const r = cobrar(empresa(), 20_000);
    expect(r.finanzas.caja).toBe(150_000 + 18_000);
    expect(r.movimientos).toEqual([
      { concepto: 'cobro', monto: 20_000 },
      { concepto: 'impuesto', monto: -2_000 },
    ]);
    expect(cobrar(empresa(), 0).movimientos).toEqual([{ concepto: 'cobro', monto: 0 }]);
    expect(() => cobrar(empresa(), 1.5)).toThrow(RangeError);
    expect(() => cobrar(empresa(), -1)).toThrow(RangeError);
  });

  it('el impuesto usa los parámetros que se le pasen', () => {
    const r = cobrar(empresa(), 15_000, { ...P, tasaImpuesto: 0.2 });
    expect(r.finanzas.caja).toBe(150_000 + 12_000);
  });

  it('el rescate pone 100.000 y el dueño cede el 20 %', () => {
    const justo = { ...empresa(), caja: 12_000 };
    const r = aceptarRescate(justo);
    expect(r.finanzas.caja).toBe(112_000);
    expect(r.finanzas.participacionDueno).toBeCloseTo(0.8, 10);
    expect(necesitaRescate(r.finanzas)).toBe(false);
    expect(aceptarRescate(r.finanzas).finanzas.participacionDueno).toBeCloseTo(0.64, 10);
  });

  it('sin gastos, la caja dura para siempre', () => {
    expect(mesesDeCaja(finanzasIniciales())).toBe(Number.POSITIVE_INFINITY);
    expect(necesitaRescate(finanzasIniciales())).toBe(false);
  });
});

describe('cierre de mes en la agenda', () => {
  it('el mes del juego cierra el día 1 a las 00:00 (fecha real + 44 años)', () => {
    const t = Date.parse('2026-12-12T15:00:00Z'); // 12/12/2070 del juego
    expect(textoJuego(proximoInicioDeMes(t))).toBe('2071-01-01T00:00:00.000Z');
    expect(textoJuego(proximoInicioDeMes(Date.parse('2027-01-31T23:59:59Z')))).toBe('2071-02-01T00:00:00.000Z');
  });

  it('avanzando 4 meses se cobran 4 cierres y el aviso de caja baja salta al tercero', () => {
    const T0 = Date.parse('2026-12-12T15:00:00Z');
    const base = estadoInicial(1, T0, { finanzas: empresa() });
    const conAgenda = agendar(base, [eventoCierreDeMes(T0)]);
    const r = avanzar(conAgenda, Date.parse('2027-04-02T00:00:00Z'), { [CIERRE_DE_MES]: manejadorCierreDeMes<{ finanzas: Finanzas }>() });
    expect(r.procesados).toHaveLength(4); // 1/1, 1/2, 1/3 y 1/4
    expect(r.estado.mundo.finanzas.caja).toBe(150_000 - 4 * 46_000);
    const avisos = r.procesados.map((p) => p.salidas.some((s) => s.tipo === 'caja-baja'));
    expect(avisos).toEqual([false, false, true, true]);
    expect(r.estado.agenda).toHaveLength(1);
    expect(textoJuego(r.estado.agenda[0]!.en)).toBe('2071-05-01T00:00:00.000Z');
  });
});
