import { DecisionDeBandeja, EntradaDeBandeja, Evento } from '@light-delay/contrato';
import type { Firestore } from 'firebase-admin/firestore';
import type { BandejaDeEventos, CacheDeClasificacion, EntradaDeCache, ResultadoDeEnrutar } from '../../puertos/bandejaDeEventos.js';

const LOTE = 400;

/**
 * La bandeja de eventos en Firestore. Todo es del servidor (las reglas no abren nada de esto a la app):
 * - `mundos/{m}/eventos/{id}`: el registro general. `ruteado: false` hasta que lo mira el router.
 * - `mundos/{m}/bandejas/{personaId}/entradas/{eventoId}`: lo que le llegó a cada miembro. Una subcolección por miembro
 *   permite pedir "lo que llegó después de tal hora" con un solo campo (sin índice compuesto).
 * - `mundos/{m}/decisionesDeBandeja/{eventoId}`: el registro de lo que decidió el router.
 * - `mundos/{m}/cacheClasificador/{tipo}`: lo que se guardó de la última clasificación de cada tipo de evento.
 * `mundos/{m}.eventosSinEnrutar` dice si el segundo plano tiene que mirar el mundo: se apaga acá, en la misma transacción
 * que marca los eventos, solo si no quedó ninguno sin mirar (un evento nuevo en el medio hace reintentar la transacción).
 */
export class BandejaDeEventosFirestore implements BandejaDeEventos, CacheDeClasificacion {
  constructor(private readonly db: Firestore) {}

  async eventosSinEnrutar(mundoId: string, limite: number): Promise<readonly Evento[]> {
    const q = await this.db.collection(`mundos/${mundoId}/eventos`).where('ruteado', '==', false).limit(limite).get();
    const validos: Evento[] = [];
    for (const d of q.docs) {
      const e = Evento.safeParse(d.data());
      if (e.success) validos.push(e.data);
      else await d.ref.set({ ruteado: true }, { merge: true }); // un documento roto no se puede enrutar: se da por mirado para que no quede el mundo marcado para siempre
    }
    return validos.sort((a, b) => a.enMs - b.enMs || a.id.localeCompare(b.id));
  }

  async entregar(mundoId: string, r: ResultadoDeEnrutar): Promise<void> {
    // Primero lo que se puede repetir sin daño (los ids son fijos); recién al final se marcan los eventos.
    const escrituras: { ruta: string; datos: object }[] = [
      ...r.entradas.map((e) => ({ ruta: `mundos/${mundoId}/bandejas/${e.personaId}/entradas/${e.eventoId}`, datos: EntradaDeBandeja.parse(e) })),
      ...r.decisiones.map((d) => ({ ruta: `mundos/${mundoId}/decisionesDeBandeja/${d.eventoId}`, datos: DecisionDeBandeja.parse(d) })),
    ];
    for (let i = 0; i < escrituras.length; i += LOTE) {
      const lote = this.db.batch();
      for (const w of escrituras.slice(i, i + LOTE)) lote.set(this.db.doc(w.ruta), w.datos);
      await lote.commit();
    }
    const marcados = new Set(r.enrutados);
    const mundo = this.db.doc(`mundos/${mundoId}`);
    await this.db.runTransaction(async (tx) => {
      const quedan = await tx.get(this.db.collection(`mundos/${mundoId}/eventos`).where('ruteado', '==', false).limit(marcados.size + 1));
      for (const id of marcados) tx.set(this.db.doc(`mundos/${mundoId}/eventos/${id}`), { ruteado: true }, { merge: true });
      if (!quedan.docs.some((d) => !marcados.has(d.id))) tx.set(mundo, { eventosSinEnrutar: false }, { merge: true });
    });
  }

  async entradasDe(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]> {
    const q = await this.db.collection(`mundos/${mundoId}/bandejas/${personaId}/entradas`).where('enMs', '>', desdeMs).orderBy('enMs').limit(limite).get();
    return q.docs.flatMap((d) => {
      const e = EntradaDeBandeja.safeParse(d.data());
      return e.success ? [e.data] : [];
    });
  }

  private refDeCache(mundoId: string, tipo: string) {
    return this.db.doc(`mundos/${mundoId}/cacheClasificador/t-${encodeURIComponent(tipo)}`);
  }

  async leer(mundoId: string, tipo: string): Promise<EntradaDeCache | undefined> {
    const d = await this.refDeCache(mundoId, tipo).get();
    const version = d.get('version') as unknown;
    const enMs = d.get('enMs') as unknown;
    const calzan = d.get('calzan') as unknown;
    return typeof version === 'string' && typeof enMs === 'number' && Array.isArray(calzan) && calzan.every((c) => typeof c === 'string') ? { version, enMs, calzan } : undefined;
  }

  async guardar(mundoId: string, tipo: string, entrada: EntradaDeCache): Promise<void> {
    await this.refDeCache(mundoId, tipo).set({ version: entrada.version, enMs: entrada.enMs, calzan: [...entrada.calzan] });
  }
}
