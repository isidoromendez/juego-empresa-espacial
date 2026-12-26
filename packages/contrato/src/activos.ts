/**
 * Contrato del proveedor de activos (docs/arquitectura-activos.md, secciones 1.1 y 2). El proveedor es dueño de lo que un
 * activo **es** (serie, tanque, combustible, condición, historial); el motor del juego es dueño de dónde y cuándo está.
 * Conversan por esta foto de lo físico, que la capa de entrada compone al leer.
 */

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
}

/** La nave con la que arranca la empresa de un jugador (alquilada al arrendador, hasta que haya otra). Su id sale de la empresa. */
export const unidadInicialDe = (empresaId: string): string => `u-inicial-${empresaId}`;

export const ORGANIZACION_ARRENDADOR_DE_NAVES = 'o-arrendador';
