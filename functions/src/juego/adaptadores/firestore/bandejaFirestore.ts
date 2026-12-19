import { type Firestore, FieldValue } from 'firebase-admin/firestore';
import type { BandejaDeSalida, ItemDeSalida } from '../../puertos/avisos.js';

/** Un ítem tomado hace más que esto sin cerrarse se considera abandonado (la función se cortó) y se reintenta. */
export const VIGENCIA_DE_UN_RECLAMO_MS = 5 * 60_000;

/**
 * La cola de avisos sobre `mundos/{m}/salida/*`. Cada ítem avisable se crea con `despachado: false`; se toma en una
 * transacción (`estado: 'reclamado'`) para que dos disparos a la vez no manden el mismo aviso dos veces, y se cierra
 * con `despachado: true` y el `resultado`. `mundos/{m}.avisosEnCola` dice si el barrido tiene que mirar ese mundo.
 */
export class BandejaFirestore implements BandejaDeSalida {
  constructor(private readonly db: Firestore) {}

  private sinDespachar(mundoId: string) {
    return this.db.collection(`mundos/${mundoId}/salida`).where('despachado', '==', false);
  }

  reclamar(mundoId: string, ahoraMs: number): Promise<readonly ItemDeSalida[]> {
    return this.db.runTransaction(async (tx) => {
      const q = await tx.get(this.sinDespachar(mundoId));
      const tomados = q.docs.filter((d) => {
        const desde = (d.get('avisarDesdeMs') as number | undefined) ?? (d.get('creadoEn') as number | undefined) ?? 0;
        if (desde > ahoraMs) return false; // todavía no vale (por ejemplo, un mensaje que aún está viajando)
        return d.get('estado') !== 'reclamado' || ahoraMs - ((d.get('reclamadoEnMs') as number | undefined) ?? 0) > VIGENCIA_DE_UN_RECLAMO_MS;
      });
      for (const d of tomados) tx.update(d.ref, { estado: 'reclamado', reclamadoEnMs: ahoraMs });
      return tomados.map((d) => ({
        id: d.id,
        tipo: String(d.get('tipo')),
        datos: (d.get('datos') as Record<string, unknown> | null | undefined) ?? null,
        avisarDesdeMs: (d.get('avisarDesdeMs') as number | undefined) ?? (d.get('creadoEn') as number | undefined) ?? 0,
      }));
    });
  }

  async cerrar(mundoId: string, ids: readonly string[], resultado: string, detalle?: Record<string, unknown>): Promise<void> {
    const lote = this.db.batch();
    for (const id of ids) lote.update(this.db.doc(`mundos/${mundoId}/salida/${id}`), { despachado: true, estado: 'cerrado', resultado, ...(detalle ?? {}) });
    await lote.commit();
  }

  async liberar(mundoId: string, ids: readonly string[]): Promise<void> {
    const lote = this.db.batch();
    for (const id of ids) lote.update(this.db.doc(`mundos/${mundoId}/salida/${id}`), { estado: 'pendiente', reclamadoEnMs: FieldValue.delete() });
    await lote.commit();
  }

  async ultimaAperturaMs(mundoId: string): Promise<number> {
    return ((await this.db.doc(`mundos/${mundoId}`).get()).get('ultimaAperturaMs') as number | undefined) ?? 0;
  }

  cerrarColaSiVacia(mundoId: string): Promise<void> {
    return this.db.runTransaction(async (tx) => {
      const q = await tx.get(this.sinDespachar(mundoId).limit(1));
      if (q.empty) tx.set(this.db.doc(`mundos/${mundoId}`), { avisosEnCola: false }, { merge: true });
    });
  }

  async mundosConAvisosEnCola(): Promise<readonly string[]> {
    const q = await this.db.collection('mundos').where('avisosEnCola', '==', true).get();
    return q.docs.map((d) => d.id);
  }
}
