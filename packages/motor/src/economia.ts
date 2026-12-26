/**
 * Economía: caja, sueldos, alquileres, cobros, impuesto automático y rescate.
 * Números del 03/12/2026 (docs/decisiones.md), como punto de partida: viven en
 * `PARAMETROS_ECONOMIA` para ajustarlos sin tocar las reglas. Todo en créditos
 * enteros (1 crédito ≈ 1 dólar). Funciones puras.
 */
import { ORGANIZACION_ARRENDADOR, ORGANIZACION_GOBIERNO, ORGANIZACION_BANCO, PRESTAMO_INICIAL, TASA_DE_IMPUESTO_INICIAL, impuestoDe } from '@light-delay/contrato';
import type { Manejador, NuevoEvento, Salida } from './agenda.js';
import { aInstanteJuego, aInstanteReal } from './tiempo.js';

export interface ParametrosEconomia {
  readonly capitalSemilla: number;
  readonly sueldoComun: number;
  readonly sueldoSenior: number;
  readonly alquilerNaveChica: number;
  /** Porcentaje de lo facturado que cobra el impuesto automático, de 0 a 1. (propuesta: 10 %) */
  readonly tasaImpuesto: number;
  readonly rescateMonto: number;
  /** Parte de la empresa que se lleva quien pone el rescate, de 0 a 1. */
  readonly rescateParticipacion: number;
}

export const PARAMETROS_ECONOMIA: ParametrosEconomia = {
  capitalSemilla: PRESTAMO_INICIAL,
  sueldoComun: 6_000,
  sueldoSenior: 10_000,
  alquilerNaveChica: 20_000,
  tasaImpuesto: TASA_DE_IMPUESTO_INICIAL,
  rescateMonto: 100_000,
  rescateParticipacion: 0.2,
};

export interface Gasto {
  readonly id: string;
  /** Monto mensual en créditos. */
  readonly mensual: number;
}

export interface Finanzas {
  /** Créditos en caja. Puede quedar negativa: es el descubierto que obliga a buscar rescate. */
  readonly caja: number;
  readonly sueldos: readonly Gasto[];
  readonly alquileres: readonly Gasto[];
  /** Parte de la empresa que sigue siendo del dueño (1 = toda). */
  readonly participacionDueno: number;
  /** Día del mes (1 a 28) en que se pagan los sueldos: lo elige el dueño. */
  readonly diaPagoSueldos: number;
}

export interface Movimiento {
  readonly concepto: 'sueldos' | 'alquileres' | 'cobro' | 'impuesto' | 'rescate' | 'indemnizacion' | 'reparacion' | 'gasto';
  /** Positivo entra a la caja, negativo sale. */
  readonly monto: number;
  /** La organización del otro lado (arrendador, taller, banco, gobierno, cliente): toda plata tiene dos puntas. */
  readonly con?: string;
  /** La persona del otro lado (sueldos, indemnizaciones). */
  readonly persona?: string;
}

/** Un pago a una organización más el impuesto que el comprador paga encima (docs/arquitectura-activos.md, 1.3). */
export function pagoConImpuesto(concepto: Movimiento['concepto'], monto: number, con: string, tasa: number = TASA_DE_IMPUESTO_INICIAL): readonly Movimiento[] {
  if (monto <= 0) return [];
  const impuesto = impuestoDe(monto, tasa);
  return [{ concepto, monto: -monto, con }, ...(impuesto > 0 ? [{ concepto: 'impuesto' as const, monto: -impuesto, con: ORGANIZACION_GOBIERNO }] : [])];
}

/** Cuánto sale de la caja en total por una lista de movimientos (impuestos incluidos). */
export const efectoEnCaja = (ms: readonly Movimiento[]): number => ms.reduce((t, m) => t + m.monto, 0);

export interface ResultadoFinanzas {
  readonly finanzas: Finanzas;
  readonly movimientos: readonly Movimiento[];
}

export function finanzasIniciales(p: ParametrosEconomia = PARAMETROS_ECONOMIA): Finanzas {
  return { caja: p.capitalSemilla, sueldos: [], alquileres: [], participacionDueno: 1, diaPagoSueldos: 1 };
}

const suma = (gs: readonly Gasto[]) => gs.reduce((t, g) => t + g.mensual, 0);

export function gastoMensual(f: Finanzas): number {
  return suma(f.sueldos) + suma(f.alquileres);
}

/** Cuántos meses alcanza la caja al gasto actual (Infinity si no hay gastos). */
export function mesesDeCaja(f: Finanzas): number {
  const g = gastoMensual(f);
  return g === 0 ? Number.POSITIVE_INFINITY : f.caja / g;
}

/** Ya no alcanza para pagar el próximo mes: es el momento de que aparezca el rescate. */
export function necesitaRescate(f: Finanzas): boolean {
  return f.caja < gastoMensual(f);
}

/** Paga los sueldos: salen de la caja. */
export function pagarSueldos(f: Finanzas): ResultadoFinanzas {
  const movimientos: Movimiento[] = f.sueldos.filter((g) => g.mensual > 0).map((g) => ({ concepto: 'sueldos', monto: -g.mensual, persona: g.id }));
  return { finanzas: { ...f, caja: f.caja + efectoEnCaja(movimientos) }, movimientos };
}

/** Paga los alquileres: salen de la caja. */
export function pagarAlquileres(f: Finanzas, tasa: number = TASA_DE_IMPUESTO_INICIAL): ResultadoFinanzas {
  const movimientos = pagoConImpuesto('alquileres', suma(f.alquileres), ORGANIZACION_ARRENDADOR, tasa);
  return { finanzas: { ...f, caja: f.caja + efectoEnCaja(movimientos) }, movimientos };
}

/** Paga todo el mes junto (sueldos y alquileres). */
export function pagarMes(f: Finanzas, tasa: number = TASA_DE_IMPUESTO_INICIAL): ResultadoFinanzas {
  const s = pagarSueldos(f);
  const a = pagarAlquileres(s.finanzas, tasa);
  return { finanzas: a.finanzas, movimientos: [...s.movimientos, ...a.movimientos] };
}

/** El dueño elige qué día del mes (1 a 28) se pagan los sueldos. Rige desde el próximo pago. */
export function elegirDiaDePagoSueldos(f: Finanzas, dia: number): Finanzas {
  if (!Number.isInteger(dia) || dia < 1 || dia > 28) throw new RangeError('El día de pago debe ser un entero de 1 a 28');
  return { ...f, diaPagoSueldos: dia };
}

/** Cobra un trabajo: entra lo facturado completo. El impuesto lo paga el cliente encima del precio (no la empresa). */
export function cobrar(f: Finanzas, bruto: number, cliente?: string): ResultadoFinanzas {
  if (!Number.isInteger(bruto) || bruto < 0) throw new RangeError('Lo cobrado debe ser un entero de créditos, 0 o más');
  const movimientos: Movimiento[] = bruto > 0 ? [{ concepto: 'cobro', monto: bruto, ...(cliente ? { con: cliente } : {}) }] : [];
  return { finanzas: { ...f, caja: f.caja + bruto }, movimientos };
}

/** Acepta el rescate del banco o inversor: entra el monto y el dueño cede su parte. */
export function aceptarRescate(f: Finanzas, p: ParametrosEconomia = PARAMETROS_ECONOMIA): ResultadoFinanzas {
  return {
    finanzas: {
      ...f,
      caja: f.caja + p.rescateMonto,
      participacionDueno: f.participacionDueno * (1 - p.rescateParticipacion),
    },
    movimientos: [{ concepto: 'rescate', monto: p.rescateMonto, con: ORGANIZACION_BANCO }],
  };
}

export const sueldoPorPuesto = (nivel: 'comun' | 'senior', p: ParametrosEconomia = PARAMETROS_ECONOMIA): number =>
  nivel === 'senior' ? p.sueldoSenior : p.sueldoComun;

/** Los alquileres se pagan siempre el día 1 (lo fija el contrato, no el dueño). */
export const DIA_PAGO_ALQUILERES = 1;

/**
 * Próxima vez, estrictamente después de `msReal`, que en el calendario del
 * juego es el `dia` del mes (1 a 28) a las 00:00 UTC. Devuelve instante real.
 */
export function proximoDiaDelMes(msReal: number, dia: number): number {
  if (!Number.isInteger(dia) || dia < 1 || dia > 28) throw new RangeError('El día debe ser un entero de 1 a 28');
  const j = new Date(aInstanteJuego(msReal));
  let candidato = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), dia);
  if (candidato <= aInstanteJuego(msReal)) candidato = Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 1, dia);
  return aInstanteReal(candidato);
}

export const PAGO_SUELDOS = 'pago-sueldos';
export const PAGO_ALQUILERES = 'pago-alquileres';

export function eventoPagoSueldos(desdeMs: number, f: Finanzas): NuevoEvento {
  return { en: proximoDiaDelMes(desdeMs, f.diaPagoSueldos), tipo: PAGO_SUELDOS };
}

export function eventoPagoAlquileres(desdeMs: number): NuevoEvento {
  return { en: proximoDiaDelMes(desdeMs, DIA_PAGO_ALQUILERES), tipo: PAGO_ALQUILERES };
}

type ConFinanzas = { readonly finanzas: Finanzas };

function salidasDelPago(r: ResultadoFinanzas): Salida[] {
  const salidas: Salida[] = [{ tipo: 'movimientos', datos: r.movimientos }];
  if (necesitaRescate(r.finanzas)) salidas.push({ tipo: 'caja-baja', datos: { caja: r.finanzas.caja } });
  return salidas;
}

/** Manejador del pago de sueldos: lee el día que tenga elegido el dueño para agendar el siguiente. */
export function manejadorPagoSueldos<M extends ConFinanzas>(): Manejador<M> {
  return ({ mundo, evento, azar }) => {
    const r = pagarSueldos(mundo.finanzas);
    return {
      mundo: { ...mundo, finanzas: r.finanzas },
      azar,
      nuevos: [eventoPagoSueldos(evento.en, r.finanzas)],
      salidas: salidasDelPago(r),
    };
  };
}

export function manejadorPagoAlquileres<M extends ConFinanzas>(): Manejador<M> {
  return ({ mundo, evento, azar }) => {
    const r = pagarAlquileres(mundo.finanzas);
    return {
      mundo: { ...mundo, finanzas: r.finanzas },
      azar,
      nuevos: [eventoPagoAlquileres(evento.en)],
      salidas: salidasDelPago(r),
    };
  };
}
