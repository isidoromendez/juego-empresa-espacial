/**
 * El proveedor de organizaciones (docs/arquitectura-activos.md, 1.2 y 1.3): dueño de lo que una organización es y de su
 * caja. Genera el mundo económico una sola vez (acá se crea la plata, y solo acá), lleva las transferencias con dos puntas
 * de forma idempotente y dice cuánta plata tiene cada una. No conoce el juego: habla con el contrato.
 */
import { nuevoAzar } from '@light-delay/comun';
import { type Acuerdo, ORGANIZACION_BANCO, ORGANIZACION_GOBIERNO, TASA_DE_IMPUESTO_INICIAL, type Transferencia } from '@light-delay/contrato';
import { type Organizacion, generarMundoEconomico, organizacionDeJugador, clientesPropuestosValidos } from '@light-delay/organizaciones';
import type { RepositorioDeOrganizaciones } from '../puertos/repositorioDeOrganizaciones.js';

/** La plata de las personas vive del lado de las personas: el proveedor la mueve a través de este puerto. */
export interface CuentasDePersonas {
  mover(mundoId: string, personaId: string, movimientoId: string, delta: number): Promise<'aplicado' | 'ya-estaba' | 'sin-saldo'>;
}

export interface EmpresaDeJugador {
  readonly id: string;
  readonly nombre: string;
  readonly rubro: string;
  readonly duenoUid: string;
  readonly cultura: string;
}

export type ResultadoDeTransferencia = 'aplicada' | 'rechazada' | 'incompleta';

export class ProveedorDeOrganizaciones {
  constructor(
    private readonly repo: RepositorioDeOrganizaciones,
    private readonly personas: CuentasDePersonas,
  ) {}

  /** Genera el mundo económico si no existe y crea la organización de cada empresa de jugador que falte. Idempotente. */
  async asegurarMundo(mundoId: string, semilla: number, empresas: readonly EmpresaDeJugador[], propuestos?: unknown): Promise<void> {
    if (!(await this.repo.existeElMundo(mundoId))) {
      const ocupados = empresas.map((e) => e.nombre);
      await this.repo.crearSiFaltan(mundoId, generarMundoEconomico(nuevoAzar(semilla), undefined, clientesPropuestosValidos(propuestos, ocupados)).organizaciones);
    }
    await this.repo.crearSiFaltan(mundoId, empresas.map(organizacionDeJugador));
  }

  crearAcuerdo(mundoId: string, a: Acuerdo): Promise<boolean> {
    return this.repo.crearAcuerdo(mundoId, a);
  }
  acuerdos(mundoId: string): Promise<readonly Acuerdo[]> {
    return this.repo.acuerdos(mundoId);
  }
  actualizarAcuerdo(mundoId: string, a: Acuerdo): Promise<void> {
    return this.repo.actualizarAcuerdo(mundoId, a);
  }
  cajaDe(mundoId: string, id: string): Promise<number> {
    return this.repo.leer(mundoId, id).then((o) => o?.caja ?? 0);
  }
  cambiarEstadoDeAcuerdo(mundoId: string, id: string, estado: Acuerdo['estado']): Promise<void> {
    return this.repo.cambiarEstadoDeAcuerdo(mundoId, id, estado);
  }

  todas(mundoId: string): Promise<readonly Organizacion[]> {
    return this.repo.listar(mundoId);
  }

  async cajas(mundoId: string): Promise<Readonly<Record<string, number>>> {
    return Object.fromEntries((await this.repo.listar(mundoId)).map((o) => [o.id, o.caja]));
  }

  async tasaMinimaDelBanco(mundoId: string): Promise<number | undefined> {
    return (await this.repo.leer(mundoId, ORGANIZACION_BANCO))?.politica?.tasaMensualDePrestamo;
  }

  ponerPolitica(mundoId: string, id: string, politica: NonNullable<Organizacion['politica']>): Promise<void> {
    return this.repo.ponerPolitica(mundoId, id, politica);
  }

  async tasaDeImpuesto(mundoId: string): Promise<number> {
    return (await this.repo.leer(mundoId, ORGANIZACION_GOBIERNO))?.politica?.tasaDeImpuesto ?? TASA_DE_IMPUESTO_INICIAL;
  }

  /**
   * Aplica una transferencia: primero la punta que paga (si no tiene con qué, se rechaza entera y no pasa nada), después la
   * que cobra. Cada punta es idempotente por `${id}:d` y `${id}:c`, así que repetir una transferencia a medias la completa.
   * 'incompleta' = falló algo transitorio: hay que reintentar.
   */
  async aplicar(mundoId: string, t: Transferencia): Promise<ResultadoDeTransferencia> {
    try {
      const debito = await this.mover(mundoId, t.de, `${t.id}:d`, -t.monto);
      if (debito === 'sin-saldo' || debito === 'no-existe') return 'rechazada';
      const credito = await this.mover(mundoId, t.a, `${t.id}:c`, t.monto);
      return credito === 'no-existe' ? 'rechazada' : 'aplicada';
    } catch {
      return 'incompleta';
    }
  }

  private async mover(mundoId: string, parte: Transferencia['de'], movimientoId: string, delta: number): Promise<'aplicado' | 'ya-estaba' | 'sin-saldo' | 'no-existe'> {
    if (parte.tipo === 'persona') return this.personas.mover(mundoId, parte.id, movimientoId, delta);
    const o: Organizacion | undefined = delta < 0 ? await this.repo.leer(mundoId, parte.id) : undefined;
    // El descubierto solo lo permite la empresa de un jugador: es lo que obliga a buscar un rescate.
    const permite = o?.funcion === 'empresa-del-jugador';
    return this.repo.moverCaja(mundoId, parte.id, movimientoId, delta, permite);
  }
}
