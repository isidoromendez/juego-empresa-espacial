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
  /** Con `loQueHaya`, si se pide sacar más de lo que queda, saca todo lo que queda (un motor gasta hasta vaciar el tanque). */
  moverCombustible(mundoId: string, id: string, movimientoId: string, deltaKg: number, capacidadKg: number, loQueHaya?: boolean): Promise<ResultadoDeCombustible>;
  /** Pasa `kg` de la reserva natural al tanque del productor y corre su corte de producción a `hastaMs`. Atómico e idempotente por `movimientoId`. */
  producir(mundoId: string, id: string, movimientoId: string, kg: number, hastaMs: number): Promise<'aplicado' | 'ya-estaba' | 'no-existe'>;
  /** Anota quién usa la unidad sin ser su dueña (alquiler). Idempotente. */
  asignarUsuario(mundoId: string, id: string, usuarioId: string | undefined, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'>;
  /** Aplica un imprevisto a una unidad: atómico e idempotente por `imprevistoId`. */
  aplicarImprevisto(mundoId: string, id: string, imprevistoId: string, cambios: { readonly condicion?: number; readonly escasezHastaMs?: number; readonly escasezPerdida?: number }, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'>;
  /** Cambia una unidad entera (fallas, repuestos, reparaciones): atómico e idempotente por `cambioId`. */
  transformar(mundoId: string, id: string, cambioId: string, cambio: (u: Unidad) => Unidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'>;
  mundos(): Promise<readonly string[]>;
}
