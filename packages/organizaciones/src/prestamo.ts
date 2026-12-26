/**
 * El préstamo con el que arranca cada empresa (docs/arquitectura-activos.md, 1.3): la plata sale del banco y hay que
 * devolverla con un interés bajo. El interés y la deuda los calcula el banco (capa 7); acá solo está la transferencia
 * inicial y el acuerdo que la respalda.
 */
import type { Parte, Transferencia } from '@light-delay/contrato';
import { PRESTAMO_INICIAL, TASA_MENSUAL_DEL_PRESTAMO_INICIAL } from '@light-delay/contrato';

export interface AcuerdoDePrestamo {
  readonly id: string;
  readonly tipo: 'prestamo';
  readonly acreedor: Parte;
  readonly deudor: Parte;
  readonly capital: number;
  readonly tasaMensual: number;
  readonly desdeMs: number;
}

export function prestamoInicial(args: { readonly banco: Parte; readonly empresa: Parte; readonly enMs: number }): { readonly acuerdo: AcuerdoDePrestamo; readonly transferencia: Transferencia } {
  const id = `prestamo-inicial:${args.empresa.id}`;
  return {
    acuerdo: { id, tipo: 'prestamo', acreedor: args.banco, deudor: args.empresa, capital: PRESTAMO_INICIAL, tasaMensual: TASA_MENSUAL_DEL_PRESTAMO_INICIAL, desdeMs: args.enMs },
    transferencia: { id, de: args.banco, a: args.empresa, monto: PRESTAMO_INICIAL, concepto: 'prestamo', enMs: args.enMs, nota: 'Préstamo inicial' },
  };
}
