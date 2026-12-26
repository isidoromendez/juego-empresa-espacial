/**
 * El acuerdo único (docs/arquitectura-activos.md, 1.3): un solo tipo de registro para préstamos, transportes, alquileres y
 * compras de activos. Campos duros que el sistema entiende más cláusulas en lenguaje natural que los miembros negociaron. El
 * proveedor calcula el estado con los eventos del motor; las consecuencias de un incumplimiento las deciden las personas.
 */
export const TIPOS_DE_ACUERDO = ['compra-de-activo', 'alquiler-de-activo', 'transporte', 'prestamo'] as const;
export type TipoDeAcuerdo = (typeof TIPOS_DE_ACUERDO)[number];
export type EstadoDeAcuerdo = 'vigente' | 'cumplido' | 'incumplido' | 'cancelado';

export interface Acuerdo {
  readonly id: string;
  readonly tipo: TipoDeAcuerdo;
  readonly estado: EstadoDeAcuerdo;
  /** La empresa del jugador (o la organización) que lo pide. */
  readonly empresaId: string;
  /** La otra parte: la organización que vende, alquila, presta o contrata. */
  readonly contraparteId: string;
  /** Monto principal en créditos, sin el impuesto (precio, capital o pago). */
  readonly monto: number;
  /** La línea de impuesto, aparte y visible (la paga quien compra). */
  readonly impuesto: number;
  /** Para alquileres y préstamos: lo que se paga por mes. */
  readonly mensual?: number;
  readonly unidadId?: string;
  readonly carga?: { readonly kg: number; readonly origen: string; readonly destino: string };
  readonly venceMs?: number;
  /** Préstamos: tasa de interés por período (mensual). El capital que falta pagar está en `monto`. */
  readonly tasaMensual?: number;
  /** Préstamos: hasta cuándo el banco ya cobró intereses. */
  readonly cobradoHastaMs?: number;
  /** Préstamos: cuántos períodos el banco no pudo cobrar el interés (lo calcula el banco; qué consecuencia tiene lo deciden las personas). */
  readonly mesesAtrasados?: number;
  /** Ids de los últimos pagos aplicados (para no aplicar dos veces el mismo). */
  readonly pagos?: readonly string[];
  readonly creadoMs: number;
  /** Cláusulas en lenguaje natural que se negociaron. */
  readonly clausulas: readonly string[];
}

/** Una nave que se puede comprar o alquilar hoy (lo compone la capa de entrada para que los miembros la vean). */
export interface OfertaDeNave {
  readonly unidadId: string;
  readonly serie: string;
  readonly vendedorId: string;
  readonly vendedor: string;
  readonly usada: boolean;
  readonly condicion: number;
  readonly precio: number;
  /** Alquiler mensual, solo si el dueño la alquila (el arrendador). */
  readonly alquilerMensual?: number;
  readonly masaSecaKg: number;
  readonly ispS: number;
  readonly tanqueKg: number;
  readonly bodegaKg: number;
  readonly aterrizar: boolean;
}
