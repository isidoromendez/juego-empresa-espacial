/**
 * Economía: caja, sueldos, alquileres, cobros, impuesto automático y rescate.
 * Números del 03/12/2026 (docs/decisiones.md), como punto de partida: viven en
 * `PARAMETROS_ECONOMIA` para ajustarlos sin tocar las reglas. Todo en créditos
 * enteros (1 crédito ≈ 1 dólar). Funciones puras.
 */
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
  capitalSemilla: 150_000,
  sueldoComun: 6_000,
  sueldoSenior: 10_000,
  alquilerNaveChica: 20_000,
  tasaImpuesto: 0.1,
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
}

export interface Movimiento {
  readonly concepto: 'sueldos' | 'alquileres' | 'cobro' | 'impuesto' | 'rescate';
  /** Positivo entra a la caja, negativo sale. */
  readonly monto: number;
}

export interface ResultadoFinanzas {
  readonly finanzas: Finanzas;
  readonly movimientos: readonly Movimiento[];
}

export function finanzasIniciales(p: ParametrosEconomia = PARAMETROS_ECONOMIA): Finanzas {
  return { caja: p.capitalSemilla, sueldos: [], alquileres: [], participacionDueno: 1 };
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

/** Paga el mes: sueldos y alquileres salen de la caja. */
export function pagarMes(f: Finanzas): ResultadoFinanzas {
  const s = suma(f.sueldos);
  const a = suma(f.alquileres);
  const movimientos: Movimiento[] = [];
  if (s > 0) movimientos.push({ concepto: 'sueldos', monto: -s });
  if (a > 0) movimientos.push({ concepto: 'alquileres', monto: -a });
  return { finanzas: { ...f, caja: f.caja - s - a }, movimientos };
}

/** Cobra un trabajo: entra lo facturado y el motor descuenta el impuesto sin decisiones. */
export function cobrar(f: Finanzas, bruto: number, p: ParametrosEconomia = PARAMETROS_ECONOMIA): ResultadoFinanzas {
  if (!Number.isInteger(bruto) || bruto < 0) throw new RangeError('Lo cobrado debe ser un entero de créditos, 0 o más');
  const impuesto = Math.round(bruto * p.tasaImpuesto);
  const movimientos: Movimiento[] = [{ concepto: 'cobro', monto: bruto }];
  if (impuesto > 0) movimientos.push({ concepto: 'impuesto', monto: -impuesto });
  return { finanzas: { ...f, caja: f.caja + bruto - impuesto }, movimientos };
}

/** Acepta el rescate del banco o inversor: entra el monto y el dueño cede su parte. */
export function aceptarRescate(f: Finanzas, p: ParametrosEconomia = PARAMETROS_ECONOMIA): ResultadoFinanzas {
  return {
    finanzas: {
      ...f,
      caja: f.caja + p.rescateMonto,
      participacionDueno: f.participacionDueno * (1 - p.rescateParticipacion),
    },
    movimientos: [{ concepto: 'rescate', monto: p.rescateMonto }],
  };
}

export const sueldoPorPuesto = (nivel: 'comun' | 'senior', p: ParametrosEconomia = PARAMETROS_ECONOMIA): number =>
  nivel === 'senior' ? p.sueldoSenior : p.sueldoComun;

/** Primer instante (real) del mes siguiente del calendario del juego, a las 00:00 UTC. */
export function proximoInicioDeMes(msReal: number): number {
  const j = new Date(aInstanteJuego(msReal));
  return aInstanteReal(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 1, 1));
}

/** Evento de la agenda que cierra el mes. */
export const CIERRE_DE_MES = 'cierre-de-mes';

export function eventoCierreDeMes(desdeMs: number): NuevoEvento {
  return { en: proximoInicioDeMes(desdeMs), tipo: CIERRE_DE_MES };
}

/** Manejador del cierre de mes para cualquier mundo que tenga `finanzas`. */
export function manejadorCierreDeMes<M extends { readonly finanzas: Finanzas }>(): Manejador<M> {
  return ({ mundo, evento, azar }) => {
    const r = pagarMes(mundo.finanzas);
    const salidas: Salida[] = [{ tipo: 'movimientos', datos: r.movimientos }];
    if (necesitaRescate(r.finanzas)) salidas.push({ tipo: 'caja-baja', datos: { caja: r.finanzas.caja } });
    return {
      mundo: { ...mundo, finanzas: r.finanzas },
      azar,
      nuevos: [eventoCierreDeMes(evento.en)],
      salidas,
    };
  };
}
