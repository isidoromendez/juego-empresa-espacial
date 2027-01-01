/**
 * Proveedor de activos sobre Firestore (Admin SDK).
 * - `proveedorActivos/{mundoId}/series/{id}`: `{ datos (texto JSON de la serie) }`.
 * - `proveedorActivos/{mundoId}/unidades/{id}`: `{ datos (texto JSON de la unidad, sin el combustible), combustibleKg, aplicados }`.
 *   El combustible es un campo propio para moverlo de forma atómica; `aplicados` guarda los ids de lo último aplicado (idempotencia).
 * Solo lo toca el servidor: las reglas lo cierran a los clientes.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { MAX_HISTORIAL_POR_UNIDAD, MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { EventoDeUnidad, Serie, Unidad } from '@light-delay/activos';
import type { RepositorioDeActivos, ResultadoDeCombustible } from '../../puertos/repositorioDeActivos.js';

const aUnidad = (d: FirebaseFirestore.DocumentSnapshot): Unidad => ({ ...(JSON.parse(String(d.get('datos'))) as Unidad), combustibleKg: Number(d.get('combustibleKg')) });

export class RepositorioDeActivosFirestore implements RepositorioDeActivos {
  constructor(private readonly db: Firestore) {}
  private series_(m: string) {
    return this.db.collection(`proveedorActivos/${m}/series`);
  }
  private unidades_(m: string) {
    return this.db.collection(`proveedorActivos/${m}/unidades`);
  }
  async existeElMundo(m: string): Promise<boolean> {
    return !(await this.series_(m).limit(1).get()).empty;
  }
  async crearSiFaltan(m: string, series: readonly Serie[], unidades: readonly Unidad[]): Promise<void> {
    const yaExiste = (e: { code?: number }) => {
      if (e.code !== 6) throw e; // 6 = ya existe: no se toca
    };
    for (const s of series) await this.series_(m).doc(s.id).create({ datos: JSON.stringify(s) }).catch(yaExiste);
    for (const u of unidades) {
      const { combustibleKg, ...resto } = u;
      await this.unidades_(m).doc(u.id).create({ datos: JSON.stringify(resto), combustibleKg, aplicados: [] }).catch(yaExiste);
    }
  }
  async serie(m: string, id: string): Promise<Serie | undefined> {
    const d = await this.series_(m).doc(id).get();
    return d.exists ? (JSON.parse(String(d.get('datos'))) as Serie) : undefined;
  }
  async series(m: string): Promise<readonly Serie[]> {
    return (await this.series_(m).get()).docs.map((d) => JSON.parse(String(d.get('datos'))) as Serie);
  }
  async unidad(m: string, id: string): Promise<Unidad | undefined> {
    const d = await this.unidades_(m).doc(id).get();
    return d.exists ? aUnidad(d) : undefined;
  }
  async unidades(m: string): Promise<readonly Unidad[]> {
    return (await this.unidades_(m).get()).docs.map(aUnidad);
  }
  async traspasar(m: string, id: string, nuevoDuenoId: string, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const u = JSON.parse(String(d.get('datos'))) as Omit<Unidad, 'combustibleKg'>;
      if (u.duenoId === nuevoDuenoId) return 'ya-estaba' as const;
      tx.update(ref, { datos: JSON.stringify({ ...u, duenoId: nuevoDuenoId, historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) }) });
      return 'aplicado' as const;
    });
  }
  async moverCombustible(m: string, id: string, movimientoId: string, deltaKg: number, capacidadKg: number, loQueHaya = false): Promise<ResultadoDeCombustible> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const aplicados = d.get('aplicados') as string[];
      if (aplicados.includes(movimientoId)) return 'ya-estaba' as const;
      const actual = Number(d.get('combustibleKg'));
      const delta = loQueHaya ? Math.max(deltaKg, -actual) : deltaKg;
      if (actual + delta < 0) return 'sin-combustible' as const;
      if (actual + delta > capacidadKg) return 'sin-lugar' as const;
      tx.update(ref, { combustibleKg: actual + delta, aplicados: [...aplicados, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
      return 'aplicado' as const;
    });
  }
  async producir(m: string, id: string, movimientoId: string, kg: number, hastaMs: number): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const aplicados = d.get('aplicados') as string[];
      if (aplicados.includes(movimientoId)) return 'ya-estaba' as const;
      const u = JSON.parse(String(d.get('datos'))) as Omit<Unidad, 'combustibleKg'>;
      tx.update(ref, {
        combustibleKg: Number(d.get('combustibleKg')) + kg,
        datos: JSON.stringify({ ...u, reservaKg: Math.max(0, (u.reservaKg ?? 0) - kg), produccionAlMs: hastaMs }),
        aplicados: [...aplicados, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA),
      });
      return 'aplicado' as const;
    });
  }
  async aplicarImprevisto(m: string, id: string, imprevistoId: string, cambios: { readonly condicion?: number; readonly escasezHastaMs?: number; readonly escasezPerdida?: number }, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const aplicados = d.get('aplicados') as string[];
      if (aplicados.includes(imprevistoId)) return 'ya-estaba' as const;
      const u = JSON.parse(String(d.get('datos'))) as Omit<Unidad, 'combustibleKg'>;
      const nueva = { ...u, ...(cambios.condicion !== undefined ? { condicion: cambios.condicion } : {}), ...(cambios.escasezHastaMs !== undefined ? { escasezHastaMs: cambios.escasezHastaMs, escasezPerdida: cambios.escasezPerdida ?? 0 } : {}), historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) };
      tx.update(ref, { datos: JSON.stringify(nueva), aplicados: [...aplicados, imprevistoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
      return 'aplicado' as const;
    });
  }
  async transformar(m: string, id: string, cambioId: string, cambio: (u: Unidad) => Unidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const aplicados = d.get('aplicados') as string[];
      if (aplicados.includes(cambioId)) return 'ya-estaba' as const;
      const { combustibleKg, ...resto } = cambio(aUnidad(d));
      tx.update(ref, { datos: JSON.stringify({ ...resto, historial: resto.historial.slice(-MAX_HISTORIAL_POR_UNIDAD) }), combustibleKg, aplicados: [...aplicados, cambioId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
      return 'aplicado' as const;
    });
  }
  async asignarUsuario(m: string, id: string, usuarioId: string | undefined, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const ref = this.unidades_(m).doc(id);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists) return 'no-existe' as const;
      const { usuarioId: _viejo, ...u } = JSON.parse(String(d.get('datos'))) as Omit<Unidad, 'combustibleKg'>;
      void _viejo;
      if (_viejo === usuarioId) return 'ya-estaba' as const;
      tx.update(ref, { datos: JSON.stringify({ ...u, ...(usuarioId ? { usuarioId } : {}), historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) }) });
      return 'aplicado' as const;
    });
  }
  async mundos(): Promise<readonly string[]> {
    return (await this.db.collection('proveedorActivos').listDocuments()).map((d) => d.id);
  }
}
