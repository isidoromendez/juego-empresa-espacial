/**
 * Contrato del proveedor de activos (docs/arquitectura-activos.md, secciones 1.1 y 2). El proveedor es dueño de lo que un
 * activo **es** (serie, tanque, combustible, condición, historial); el motor del juego es dueño de dónde y cuándo está.
 * Conversan por esta foto de lo físico, que la capa de entrada compone al leer.
 */

/** Una falla activa de una unidad: lo que está roto hasta que alguien lo repare. Si se arregla a bordo y cuánto pesan sus repuestos nace con el defecto. */
export interface Averia {
  readonly id: string;
  readonly componente: 'motor' | 'tanque' | 'aviónica' | 'estructura';
  /** Cuánto afecta (fracción): el efecto depende del componente. */
  readonly gravedad: number;
  readonly reparableABordo: boolean;
  readonly repuestosKg: number;
  readonly desdeMs: number;
}

/** Algo que le pasó a una unidad (una falla, una tormenta) y que todavía puede no saber nadie. */
export interface Incidente {
  readonly id: string;
  readonly enMs: number;
  readonly texto: string;
}

/** Créditos por kilo de repuestos (valor de partida, a calibrar). */
export const PRECIO_DEL_REPUESTO_POR_KG = 40;

/** Lo físico de una unidad, tal cual está hoy en el proveedor. */
export interface FisicaDeActivo {
  readonly serie: string;
  readonly capacidades: readonly string[];
  readonly masaSecaKg: number;
  readonly empujeN: number;
  readonly ispS: number;
  readonly tanqueKg: number;
  readonly bodegaKg: number;
  /** Combustible que hay hoy en el tanque (kg). */
  readonly combustibleKg: number;
  /** 0 a 1 (1 = como nueva). */
  readonly condicion: number;
  /** Repuestos que lleva a bordo (kg): son masa, gastan combustible y ocupan bodega. */
  readonly repuestosKg?: number;
  readonly averias?: readonly Averia[];
  readonly incidentes?: readonly Incidente[];
}

/** La nave con la que arranca la empresa de un jugador (alquilada al arrendador, hasta que haya otra). Su id sale de la empresa. */
export const unidadInicialDe = (empresaId: string): string => `u-inicial-${empresaId}`;

export const ORGANIZACION_ARRENDADOR_DE_NAVES = 'o-arrendador';

/**
 * Lo que el motor le pide al proveedor de activos (patrón de las transferencias de plata): el motor deja operaciones en el
 * mundo y la capa de entrada las lleva, de forma idempotente por `id`. Lo que no se pudo llevar sigue esperando.
 */
export type OperacionDeActivo =
  | { readonly tipo: 'quemar'; readonly id: string; readonly unidadId: string; readonly kg: number; readonly enMs: number }
  | { readonly tipo: 'adquirir'; readonly id: string; readonly unidadId: string; readonly empresaId: string; readonly modo: 'comprar' | 'alquilar'; readonly clausulas: readonly string[]; readonly enMs: number }
  | { readonly tipo: 'pedir-prestamo'; readonly id: string; readonly empresaId: string; readonly monto: number; readonly tasaMensual: number; readonly clausulas: readonly string[]; readonly gastoMensual: number; readonly enMs: number }
  | { readonly tipo: 'pagar-prestamo'; readonly id: string; readonly empresaId: string; readonly acuerdoId: string; readonly monto: number; readonly enMs: number }
  | { readonly tipo: 'usar'; readonly id: string; readonly unidadId: string; readonly enMs: number }
  | { readonly tipo: 'cargar-repuestos'; readonly id: string; readonly unidadId: string; readonly kg: number; readonly enMs: number }
  | { readonly tipo: 'reparar'; readonly id: string; readonly unidadId: string; readonly averiaId: string; readonly repuestosKg: number; readonly enMs: number }
  | { readonly tipo: 'cargar'; readonly id: string; readonly unidadId: string; readonly kg: number; readonly empresaId: string; readonly sitio: 'tierra' | 'luna'; readonly enMs: number };
