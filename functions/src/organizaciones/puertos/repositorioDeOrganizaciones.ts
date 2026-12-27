import type { Acuerdo } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';

/** Resultado de mover plata en la cuenta de una organización: idempotente por id de movimiento. */
export type ResultadoDeCaja = 'aplicado' | 'ya-estaba' | 'sin-saldo' | 'no-existe';

/**
 * Puerto de persistencia del proveedor de organizaciones. Todo va indexado por mundo. Es lo único que el proveedor sabe del
 * almacenamiento (no sabe de Firebase).
 */
export interface RepositorioDeOrganizaciones {
  existeElMundo(mundoId: string): Promise<boolean>;
  /** Crea las organizaciones que todavía no existen (las que ya están no se tocan). */
  crearSiFaltan(mundoId: string, organizaciones: readonly Organizacion[]): Promise<void>;
  leer(mundoId: string, id: string): Promise<Organizacion | undefined>;
  listar(mundoId: string): Promise<readonly Organizacion[]>;
  /**
   * Suma o resta plata a la caja de una organización, de forma atómica e idempotente por `movimientoId`.
   * `permiteDescubierto`: puede quedar en negativo (la empresa del jugador: el descubierto es lo que obliga a buscar rescate).
   */
  moverCaja(mundoId: string, id: string, movimientoId: string, delta: number, permiteDescubierto: boolean): Promise<ResultadoDeCaja>;
  /** Mezcla la política de una organización (la perilla del administrador cambia la tasa del banco, por ejemplo). */
  ponerPolitica(mundoId: string, id: string, politica: NonNullable<Organizacion['politica']>): Promise<void>;
  /** Guarda un acuerdo nuevo (si ya existe uno con ese id, no lo toca: idempotente). Devuelve true si lo creó. */
  crearAcuerdo(mundoId: string, acuerdo: Acuerdo): Promise<boolean>;
  acuerdos(mundoId: string): Promise<readonly Acuerdo[]>;
  /** Reemplaza un acuerdo que ya existe (capital pendiente, intereses cobrados, pagos). */
  actualizarAcuerdo(mundoId: string, acuerdo: Acuerdo): Promise<void>;
  /** Cambia el estado de un acuerdo. */
  cambiarEstadoDeAcuerdo(mundoId: string, id: string, estado: Acuerdo['estado']): Promise<void>;
  /** Mundos que tienen organizaciones. */
  mundos(): Promise<readonly string[]>;
}
