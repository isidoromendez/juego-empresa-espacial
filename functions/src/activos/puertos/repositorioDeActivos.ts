import type { Serie, Unidad, EventoDeUnidad } from '@light-delay/activos';

export type ResultadoDeCombustible = 'aplicado' | 'ya-estaba' | 'sin-combustible' | 'sin-lugar' | 'no-existe';

/** Puerto de persistencia del proveedor de activos: todo indexado por mundo. No sabe de Firebase. */
export interface RepositorioDeActivos {
  existeElMundo(mundoId: string): Promise<boolean>;
  /** Crea lo que todavía no existe (lo que ya está no se toca). */
  crearSiFaltan(mundoId: string, series: readonly Serie[], unidades: readonly Unidad[]): Promise<void>;
  serie(mundoId: string, id: string): Promise<Serie | undefined>;
  series(mundoId: string): Promise<readonly Serie[]>;
  unidad(mundoId: string, id: string): Promise<Unidad | undefined>;
  unidades(mundoId: string): Promise<readonly Unidad[]>;
  /** Pasa la unidad a otro dueño (idempotente: si ya es suyo, no pasa nada) y anota el traspaso. */
  traspasar(mundoId: string, id: string, nuevoDuenoId: string, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'>;
  /** Suma o resta combustible al tanque, de forma atómica e idempotente por `movimientoId`. */
  moverCombustible(mundoId: string, id: string, movimientoId: string, deltaKg: number, capacidadKg: number): Promise<ResultadoDeCombustible>;
  mundos(): Promise<readonly string[]>;
}
