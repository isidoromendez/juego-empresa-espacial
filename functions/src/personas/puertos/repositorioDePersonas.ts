import type { FichaDelProveedor } from '@light-delay/personas';

/** Resultado de mover plata en la cuenta de una persona: idempotente por id de movimiento. */
export type ResultadoDeMovimiento = 'aplicado' | 'ya-estaba' | 'sin-saldo';

export interface RegistroDeDespertar {
  readonly enMs: number;
  readonly motivo: string;
  readonly origen: string;
  readonly funcionPropuesta?: string | undefined;
  readonly descartes: readonly string[];
}

/**
 * Puerto de persistencia del proveedor. Todo va indexado por mundo: una persona nunca se ve desde otro mundo.
 * Es lo único que el proveedor sabe del almacenamiento (no sabe de Firebase).
 */
export interface RepositorioDePersonas {
  leer(mundoId: string, personaId: string): Promise<FichaDelProveedor | undefined>;
  guardar(mundoId: string, ficha: FichaDelProveedor): Promise<void>;
  /** Los mundos que tienen personas (para la poda programada). */
  mundos(): Promise<readonly string[]>;
  listar(mundoId: string): Promise<readonly FichaDelProveedor[]>;
  /** Respuestas ya dadas, por clave de idempotencia (así repetir una llamada no repite el trabajo). */
  leerRespuesta(mundoId: string, clave: string): Promise<unknown | undefined>;
  guardarRespuesta(mundoId: string, clave: string, respuesta: unknown, enMs: number): Promise<void>;
  registrarDespertar(mundoId: string, personaId: string, registro: RegistroDeDespertar): Promise<void>;
  contarDespertares(mundoId: string, personaId: string, desdeMs: number): Promise<number>;
  /** La plata de la persona (docs/arquitectura-activos.md, 1.3): vive del lado de la persona, no en su ficha, para que ninguna otra escritura la pise. `delta` suma o resta; no puede quedar negativa. Idempotente por `movimientoId`. */
  moverSaldo(mundoId: string, personaId: string, movimientoId: string, delta: number): Promise<ResultadoDeMovimiento>;
  saldoDe(mundoId: string, personaId: string): Promise<number>;
  /** Poda: borra registros, respuestas y personas terminadas más viejas que el corte de cada uno. Devuelve cuántos borró. */
  limpiar(mundoId: string, cortes: { readonly registroMs: number; readonly respuestasMs: number; readonly terminadasMs: number }): Promise<number>;
}
