/**
 * Pasa los movimientos de una empresa a transferencias de dos puntas (docs/arquitectura-activos.md, 1.3). El motor deja las
 * transferencias en `transferenciasPendientes`; la capa de entrada las lleva al proveedor de organizaciones, de forma
 * idempotente. La caja de la empresa en el mundo es una foto: la verdad está en el proveedor. Funciones puras.
 */
import {
  MAX_TRANSFERENCIAS_PENDIENTES,
  ORGANIZACION_GOBIERNO,
  TASA_DE_IMPUESTO_INICIAL,
  impuestoDe,
  parteDeOrganizacion,
  parteDePersona,
  type Parte,
  type Transferencia,
} from '@light-delay/contrato';
import type { Movimiento } from './economia.js';
import type { DatosMundo } from './nucleo.js';

export interface ContextoDeTransferencias {
  readonly empresaId: string;
  /** Prefijo de idempotencia: el mismo hecho del mundo siempre arma los mismos ids. */
  readonly idBase: string;
  readonly enMs: number;
  readonly tasa?: number;
}

export const tasaDelMundo = (m: Pick<DatosMundo, 'tasaDeImpuesto'>): number => m.tasaDeImpuesto ?? TASA_DE_IMPUESTO_INICIAL;

export function transferenciasDe(ctx: ContextoDeTransferencias, movimientos: readonly Movimiento[]): readonly Transferencia[] {
  const tasa = ctx.tasa ?? TASA_DE_IMPUESTO_INICIAL;
  const empresa = parteDeOrganizacion(ctx.empresaId);
  const gobierno = parteDeOrganizacion(ORGANIZACION_GOBIERNO);
  const salida: Transferencia[] = [];
  movimientos.forEach((m, i) => {
    const id = `${ctx.idBase}:${i}`;
    const otro: Parte | undefined = m.persona ? parteDePersona(m.persona) : m.con ? parteDeOrganizacion(m.con) : undefined;
    const monto = Math.abs(m.monto);
    if (!otro || monto === 0) return;
    const base = { monto, enMs: ctx.enMs };
    if (m.concepto === 'sueldos') {
      salida.push({ id, de: empresa, a: otro, concepto: 'sueldo', ...base });
      const imp = impuestoDe(monto, tasa);
      if (imp > 0) salida.push({ id: `${id}:imp`, de: otro, a: gobierno, concepto: 'impuesto-del-sueldo', monto: imp, enMs: ctx.enMs });
    } else if (m.concepto === 'cobro') {
      salida.push({ id, de: otro, a: empresa, concepto: 'compra', ...base });
      const imp = impuestoDe(monto, tasa);
      if (imp > 0) salida.push({ id: `${id}:imp`, de: otro, a: gobierno, concepto: 'impuesto', monto: imp, enMs: ctx.enMs });
    } else if (m.concepto === 'rescate') {
      salida.push({ id, de: otro, a: empresa, concepto: 'rescate', ...base });
    } else {
      const concepto = m.concepto === 'alquileres' ? 'alquiler' : m.concepto === 'reparacion' ? 'reparacion' : m.concepto === 'indemnizacion' ? 'indemnizacion' : m.concepto === 'gasto' ? 'gasto' : 'impuesto';
      if (m.monto < 0) salida.push({ id, de: empresa, a: otro, concepto, ...base });
      else salida.push({ id, de: otro, a: empresa, concepto, ...base });
    }
  });
  return salida;
}

/** Suma transferencias a las pendientes del mundo; si hay de más, se descartan las más viejas. */
export function encolarTransferencias(mundo: DatosMundo, ts: readonly Transferencia[]): DatosMundo {
  if (ts.length === 0) return mundo;
  return { ...mundo, transferenciasPendientes: [...(mundo.transferenciasPendientes ?? []), ...ts].slice(-MAX_TRANSFERENCIAS_PENDIENTES) };
}

/** Registra los movimientos de una empresa como transferencias pendientes. */
export function registrarMovimientos(mundo: DatosMundo, ctx: Omit<ContextoDeTransferencias, 'tasa'>, movimientos: readonly Movimiento[]): DatosMundo {
  return encolarTransferencias(mundo, transferenciasDe({ ...ctx, tasa: tasaDelMundo(mundo) }, movimientos));
}
