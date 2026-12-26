/**
 * Cómo se arman las transferencias de una operación comercial (docs/arquitectura-activos.md, 1.3). Decidido por Isidoro:
 * - El comprador paga el impuesto encima del precio; el vendedor recibe el precio completo.
 * - En un sueldo, la empresa paga exactamente el sueldo y quien cobra paga el impuesto sobre lo que cobró.
 * - Lo que va "contra el mundo" no existe: toda plata tiene dos puntas.
 * Todo puro. La tasa la fija la política del gobierno.
 */
import type { ConceptoDeTransferencia, Parte, Transferencia } from '@light-delay/contrato';

export const impuestoDe = (monto: number, tasa: number): number => Math.round(monto * tasa);

export interface OperacionComercial {
  /** Clave de idempotencia de toda la operación (cada transferencia suma un sufijo). */
  readonly id: string;
  readonly comprador: Parte;
  readonly vendedor: Parte;
  readonly gobierno: Parte;
  readonly precio: number;
  readonly tasa: number;
  readonly concepto: ConceptoDeTransferencia;
  readonly enMs: number;
  readonly nota?: string | undefined;
}

/** Compra: precio al vendedor e impuesto al gobierno, los dos a cargo del comprador. */
export function planificarCompra(o: OperacionComercial): readonly Transferencia[] {
  const impuesto = impuestoDe(o.precio, o.tasa);
  return [
    { id: `${o.id}:precio`, de: o.comprador, a: o.vendedor, monto: o.precio, concepto: o.concepto, enMs: o.enMs, ...(o.nota ? { nota: o.nota } : {}) },
    ...(impuesto > 0 ? [{ id: `${o.id}:impuesto`, de: o.comprador, a: o.gobierno, monto: impuesto, concepto: 'impuesto' as const, enMs: o.enMs }] : []),
  ];
}

export interface PagoDeSueldo {
  readonly id: string;
  readonly empresa: Parte;
  readonly persona: Parte;
  readonly gobierno: Parte;
  readonly sueldo: number;
  readonly tasa: number;
  readonly enMs: number;
}

/** Sueldo: la empresa paga el sueldo entero; la persona paga el impuesto sobre lo cobrado. */
export function planificarSueldo(p: PagoDeSueldo): readonly Transferencia[] {
  const impuesto = impuestoDe(p.sueldo, p.tasa);
  return [
    { id: `${p.id}:sueldo`, de: p.empresa, a: p.persona, monto: p.sueldo, concepto: 'sueldo', enMs: p.enMs },
    ...(impuesto > 0 ? [{ id: `${p.id}:impuesto`, de: p.persona, a: p.gobierno, monto: impuesto, concepto: 'impuesto-del-sueldo' as const, enMs: p.enMs }] : []),
  ];
}
