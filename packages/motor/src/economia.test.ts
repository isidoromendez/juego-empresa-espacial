import { describe, expect, it } from 'vitest';
import { agendar, avanzar, estadoInicial } from './agenda.js';
import {
  PAGO_ALQUILERES,
  PAGO_SUELDOS,
  PARAMETROS_ECONOMIA as P,
  aceptarRescate,
  cobrar,
  elegirDiaDePagoSueldos,
  eventoPagoAlquileres,
  eventoPagoSueldos,
  finanzasIniciales,
  gastoMensual,
  manejadorPagoAlquileres,
  manejadorPagoSueldos,
  mesesDeCaja,
  necesitaRescate,
  pagarMes,
  proximoDiaDelMes,
  sueldoPorPuesto,
  type Finanzas,
} from './economia.js';
import { ORGANIZACION_ARRENDADOR, ORGANIZACION_GOBIERNO, PRESTAMO_INICIAL } from '@light-delay/contrato';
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
  it('con el préstamo inicial y ~46.000 de gasto mensual la caja dura ~15 meses (el impuesto del alquiler es aparte)', () => {
    const f = empresa();
    expect(f.caja).toBe(PRESTAMO_INICIAL);
    expect(gastoMensual(f)).toBe(46_000);
    expect(mesesDeCaja(f)).toBeGreaterThan(15);
    expect(mesesDeCaja(f)).toBeLessThan(15.5);
    let actual = f;
    for (let mes = 1; mes <= 14; mes++) actual = pagarMes(actual).finanzas;
    expect(actual.caja).toBe(PRESTAMO_INICIAL - 14 * 48_000);
    expect(necesitaRescate(actual)).toBe(true);
    expect(pagarMes(actual).finanzas.caja).toBeLessThan(0);
  });

  it('pagar el mes deja un movimiento por persona y el alquiler con su impuesto, cada uno con su contraparte', () => {
    const r = pagarMes(empresa());
    expect(r.movimientos).toEqual([
      { concepto: 'sueldos', monto: -6_000, persona: 'asistente' },
      { concepto: 'sueldos', monto: -10_000, persona: 'capitan' },
      { concepto: 'sueldos', monto: -10_000, persona: 'jefa' },
      { concepto: 'alquileres', monto: -20_000, con: ORGANIZACION_ARRENDADOR },
      { concepto: 'impuesto', monto: -2_000, con: ORGANIZACION_GOBIERNO },
    ]);
  });

  it('cobrar un envío suma todo lo facturado: el impuesto lo paga el cliente encima del precio', () => {
    const r = cobrar(empresa(), 20_000, 'o-cliente-1');
    expect(r.finanzas.caja).toBe(PRESTAMO_INICIAL + 20_000);
    expect(r.movimientos).toEqual([{ concepto: 'cobro', monto: 20_000, con: 'o-cliente-1' }]);
    expect(cobrar(empresa(), 0).movimientos).toEqual([]);
    expect(() => cobrar(empresa(), 1.5)).toThrow(RangeError);
    expect(() => cobrar(empresa(), -1)).toThrow(RangeError);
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

describe('pagos en la agenda', () => {
  const T0 = Date.parse('2026-12-12T15:00:00Z'); // 12/12/2070 del juego
  const reglas = { [PAGO_SUELDOS]: manejadorPagoSueldos<{ finanzas: Finanzas }>(), [PAGO_ALQUILERES]: manejadorPagoAlquileres<{ finanzas: Finanzas }>() };

  it('el próximo día N del mes del juego, a las 00:00 (fecha real + 44 años)', () => {
    expect(textoJuego(proximoDiaDelMes(T0, 1))).toBe('2071-01-01T00:00:00.000Z');
    expect(textoJuego(proximoDiaDelMes(T0, 15))).toBe('2070-12-15T00:00:00.000Z');
    expect(textoJuego(proximoDiaDelMes(T0, 12))).toBe('2071-01-12T00:00:00.000Z'); // hoy ya pasó las 00:00
    expect(textoJuego(proximoDiaDelMes(Date.parse('2027-01-31T23:59:59Z'), 1))).toBe('2071-02-01T00:00:00.000Z');
    expect(() => proximoDiaDelMes(T0, 29)).toThrow(RangeError);
  });

  it('el dueño elige el día de los sueldos (1 a 28) y se valida', () => {
    expect(elegirDiaDePagoSueldos(empresa(), 10).diaPagoSueldos).toBe(10);
    expect(empresa().diaPagoSueldos).toBe(1);
    expect(() => elegirDiaDePagoSueldos(empresa(), 0)).toThrow(RangeError);
    expect(() => elegirDiaDePagoSueldos(empresa(), 29)).toThrow(RangeError);
    expect(() => elegirDiaDePagoSueldos(empresa(), 5.5)).toThrow(RangeError);
  });

  it('con sueldos el 10 y alquiler el 1, en 4 meses se paga cada cosa en su día', () => {
    const f = elegirDiaDePagoSueldos(empresa(), 10);
    let e = estadoInicial(1, T0, { finanzas: f });
    e = agendar(e, [eventoPagoSueldos(T0, f), eventoPagoAlquileres(T0)]);
    const r = avanzar(e, Date.parse('2027-04-12T00:00:00Z'), reglas);
    const fechas = r.procesados.map((p) => `${textoJuego(p.evento.en).slice(0, 10)} ${p.evento.tipo}`);
    expect(fechas).toEqual([
      '2071-01-01 pago-alquileres',
      '2071-01-10 pago-sueldos',
      '2071-02-01 pago-alquileres',
      '2071-02-10 pago-sueldos',
      '2071-03-01 pago-alquileres',
      '2071-03-10 pago-sueldos',
      '2071-04-01 pago-alquileres',
      '2071-04-10 pago-sueldos',
    ]);
    expect(r.estado.mundo.finanzas.caja).toBe(PRESTAMO_INICIAL - 4 * 48_000);
  });

  it('si el dueño cambia el día, rige desde el pago siguiente', () => {
    const f = empresa();
    let e = estadoInicial(1, T0, { finanzas: f });
    e = agendar(e, [eventoPagoSueldos(T0, f)]);
    const r1 = avanzar(e, Date.parse('2027-01-01T00:00:00Z'), reglas);
    const cambiado = { ...r1.estado, mundo: { finanzas: elegirDiaDePagoSueldos(r1.estado.mundo.finanzas, 20) } };
    const r2 = avanzar(cambiado, Date.parse('2027-02-25T00:00:00Z'), reglas);
    // el pago ya agendado para el 1/2 sale en su fecha; el siguiente cae el día 20
    expect(r2.procesados.map((p) => textoJuego(p.evento.en).slice(0, 10))).toEqual(['2071-02-01', '2071-02-20']);
  });

  it('avisa caja baja cuando no alcanza para el mes siguiente', () => {
    const f = { ...empresa(), caja: 60_000 };
    let e = estadoInicial(1, T0, { finanzas: f });
    e = agendar(e, [eventoPagoSueldos(T0, f), eventoPagoAlquileres(T0)]);
    const r = avanzar(e, Date.parse('2027-01-02T00:00:00Z'), reglas);
    const avisos = r.procesados.flatMap((p) => p.salidas.filter((s) => s.tipo === 'caja-baja'));
    expect(avisos).toHaveLength(2); // 60.000 - 20.000 = 40.000 < 46.000, y tras sueldos también
  });
});
