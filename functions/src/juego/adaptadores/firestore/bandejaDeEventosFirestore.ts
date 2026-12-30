import { DecisionDeBandeja, EntradaDeBandeja, Evento } from '@light-delay/contrato';
import { type Firestore, FieldValue } from 'firebase-admin/firestore';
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
    // Cada miembro con entradas nuevas queda marcado: es lo que mira el segundo plano para despertarlo.
    const ultima = new Map<string, number>();
    for (const e of r.entradas) ultima.set(e.personaId, Math.max(ultima.get(e.personaId) ?? 0, e.enrutadaEnMs));
    for (const [personaId, enrutadaEnMs] of ultima) {
      escrituras.push({ ruta: `mundos/${mundoId}/bandejas/${personaId}`, datos: { sinVer: true, ultimaEnMs: enrutadaEnMs } });
    }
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

  async miembrosConEntradasSinVer(mundoId: string, limite: number): Promise<readonly string[]> {
    const q = await this.db.collection(`mundos/${mundoId}/bandejas`).where('sinVer', '==', true).limit(limite).get();
    return q.docs.map((d) => d.id);
  }

  async entradasSinVer(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]> {
    const doc = await this.db.doc(`mundos/${mundoId}/bandejas/${personaId}`).get();
    const visto = doc.get('vistoHastaMs') as unknown;
    const desde = Math.max(desdeMs, typeof visto === 'number' ? visto : -1);
    const q = await this.db.collection(`mundos/${mundoId}/bandejas/${personaId}/entradas`).where('enrutadaEnMs', '>', desde).orderBy('enrutadaEnMs').limit(limite).get();
    return q.docs.flatMap((d) => {
      const e = EntradaDeBandeja.safeParse(d.data());
      return e.success ? [e.data] : [];
    });
  }

  async anotarMotivoSinDespertar(mundoId: string, personaId: string, motivo: string | null, enMs: number): Promise<void> {
    const ref = this.db.doc(`mundos/${mundoId}/bandejas/${personaId}`);
    if (motivo === null) {
      if ((await ref.get()).get('motivoSinDespertar') !== undefined) await ref.update({ motivoSinDespertar: FieldValue.delete() });
      return;
    }
    await ref.set({ motivoSinDespertar: `${motivo.slice(0, 300)} (${new Date(enMs).toISOString()})` }, { merge: true });
  }

  async motivosSinDespertar(mundoId: string, limite: number): Promise<Readonly<Record<string, string>>> {
    const q = await this.db.collection(`mundos/${mundoId}/bandejas`).where('sinVer', '==', true).limit(limite).get();
    return Object.fromEntries(q.docs.flatMap((d) => (typeof d.get('motivoSinDespertar') === 'string' ? [[d.id, d.get('motivoSinDespertar') as string]] : [])));
  }

  async marcarVistas(mundoId: string, personaId: string, hastaMs: number): Promise<void> {
    const ref = this.db.doc(`mundos/${mundoId}/bandejas/${personaId}`);
    await this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      const visto = d.get('vistoHastaMs') as unknown;
      const ultima = d.get('ultimaEnMs') as unknown;
      const hasta = Math.max(hastaMs, typeof visto === 'number' ? visto : -1);
      // Si el router puso algo más nuevo mientras tanto, sigue habiendo entradas sin ver.
      tx.set(ref, { vistoHastaMs: hasta, sinVer: typeof ultima === 'number' ? ultima > hasta : false }, { merge: true });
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
