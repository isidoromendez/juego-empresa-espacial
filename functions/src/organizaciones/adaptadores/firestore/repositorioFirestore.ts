/**
 * Proveedor de organizaciones sobre Firestore (Admin SDK).
 * - `proveedorOrganizaciones/{mundoId}/organizaciones/{id}`: `{ datos (texto JSON de la organización, sin la caja), caja, aplicadas }`.
 *   La caja es un campo propio para moverla de forma atómica; `aplicadas` guarda los ids de lo último aplicado (idempotencia).
 * Solo lo toca el servidor: las reglas lo cierran a los clientes.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { type Acuerdo, MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';
import type { RepositorioDeOrganizaciones, ResultadoDeCaja } from '../../puertos/repositorioDeOrganizaciones.js';

const aOrganizacion = (d: FirebaseFirestore.DocumentSnapshot): Organizacion => ({ ...(JSON.parse(String(d.get('datos'))) as Organizacion), caja: Number(d.get('caja')) });

export class RepositorioDeOrganizacionesFirestore implements RepositorioDeOrganizaciones {
  constructor(private readonly db: Firestore) {}

  private col(m: string) {
    return this.db.collection(`proveedorOrganizaciones/${m}/organizaciones`);
  }

  async existeElMundo(m: string): Promise<boolean> {
    return !(await this.col(m).limit(1).get()).empty;
  }
  async crearSiFaltan(m: string, organizaciones: readonly Organizacion[]): Promise<void> {
    for (const o of organizaciones) {
      const { caja, ...resto } = o;
      await this.col(m)
        .doc(o.id)
        .create({ datos: JSON.stringify(resto), caja, aplicadas: [] })
        .catch((e: { code?: number }) => {
          if (e.code !== 6) throw e; // 6 = ya existe: no se toca
        });
    }
  }
  async leer(m: string, id: string): Promise<Organizacion | undefined> {
    const d = await this.col(m).doc(id).get();
    return d.exists ? aOrganizacion(d) : undefined;
  }
  async listar(m: string): Promise<readonly Organizacion[]> {
    return (await this.col(m).get()).docs.map(aOrganizacion);
  }
  async moverCaja(m: string, id: string, movimientoId: string, delta: number, permiteDescubierto: boolean): Promise<ResultadoDeCaja> {
    const ref = this.col(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const aplicadas = d.get('aplicadas') as string[];
      if (aplicadas.includes(movimientoId)) return 'ya-estaba' as const;
      const caja = Number(d.get('caja'));
      if (!permiteDescubierto && caja + delta < 0) return 'sin-saldo' as const;
      tx.update(ref, { caja: caja + delta, aplicadas: [...aplicadas, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
      return 'aplicado' as const;
    });
  }
  async ponerPolitica(m: string, id: string, politica: NonNullable<Organizacion['politica']>): Promise<void> {
    const ref = this.col(m).doc(id);
    await this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return;
      const datos = JSON.parse(String(d.get('datos'))) as Omit<Organizacion, 'caja'>;
      tx.update(ref, { datos: JSON.stringify({ ...datos, politica: { ...datos.politica, ...politica } }) });
    });
  }
  /** `proveedorOrganizaciones/{mundoId}/acuerdos/{id}`: `{ datos (texto JSON del acuerdo) }`. */
  private acuerdosCol(m: string) {
    return this.db.collection(`proveedorOrganizaciones/${m}/acuerdos`);
  }
  async crearAcuerdo(m: string, acuerdo: Acuerdo): Promise<boolean> {
    return this.acuerdosCol(m)
      .doc(acuerdo.id)
      .create({ datos: JSON.stringify(acuerdo) })
      .then(() => true)
      .catch((e: { code?: number }) => {
        if (e.code !== 6) throw e; // 6 = ya existe
        return false;
      });
  }
  async acuerdos(m: string): Promise<readonly Acuerdo[]> {
    return (await this.acuerdosCol(m).get()).docs.map((d) => JSON.parse(String(d.get('datos'))) as Acuerdo);
  }
  async actualizarAcuerdo(m: string, acuerdo: Acuerdo): Promise<void> {
    await this.acuerdosCol(m).doc(acuerdo.id).update({ datos: JSON.stringify(acuerdo) });
  }
  async cambiarEstadoDeAcuerdo(m: string, id: string, estado: Acuerdo['estado']): Promise<void> {
    const ref = this.acuerdosCol(m).doc(id);
    await this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (d.exists) tx.update(ref, { datos: JSON.stringify({ ...(JSON.parse(String(d.get('datos'))) as Acuerdo), estado }) });
    });
  }
  async mundos(): Promise<readonly string[]> {
    return (await this.db.collection('proveedorOrganizaciones').listDocuments()).map((d) => d.id);
  }
}
