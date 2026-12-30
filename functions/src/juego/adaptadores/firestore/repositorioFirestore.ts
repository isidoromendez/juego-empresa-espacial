/**
 * Repositorio de mundos sobre Firestore (Admin SDK, que pasa por encima de las reglas).
 *
 * Diseño:
 * - `mundos/{m}`: `{ miembros }`.
 * - `mundos/{m}/nucleo/actual`: `{ version, datos, huellas }`. El núcleo va como texto JSON
 *   en `datos` (Firestore no admite algunos anidados ni `undefined`); `huellas` por ruta.
 * - `mundos/{m}/comandos/{idempotencia}`: respuesta (texto JSON) y hora.
 * - Proyecciones: un documento por ruta, bajo `mundos/{m}/`.
 * - `mundos/{m}/salida/*` y `mundos/{m}/anexos/*`: se agregan con id automático.
 * Las transacciones de Firestore ya reintentan solas ante choques de escritura.
 * PROPUESTA: el núcleo en un solo documento tiene tope de 1 MiB; si crece, se parte.
 */
import { type Firestore, Timestamp } from 'firebase-admin/firestore';
import type { Json } from '@light-delay/motor';
import type { CambiosDelMundo, ConsultaMundos, MundoPendiente, RepositorioMundo, TransaccionMundo } from '../../puertos/repositorioMundo.js';

export class RepositorioFirestore implements RepositorioMundo, ConsultaMundos {
  constructor(private readonly db: Firestore) {}

  async mundosConEventosSinEnrutar(): Promise<readonly string[]> {
    const q = await this.db.collection('mundos').where('eventosSinEnrutar', '==', true).get();
    return q.docs.map((d) => d.id);
  }

  async todosLosMundos(): Promise<readonly { readonly mundoId: string; readonly ultimaAperturaMs: number }[]> {
    const q = await this.db.collection('mundos').select('ultimaAperturaMs').get();
    return q.docs.map((d) => ({ mundoId: d.id, ultimaAperturaMs: (d.get('ultimaAperturaMs') as number | undefined) ?? 0 }));
  }

  /** Un solo campo en la consulta (no hace falta índice compuesto); el resto se filtra en código. */
  async mundosConEventosVencidos(ahoraMs: number): Promise<readonly MundoPendiente[]> {
    const q = await this.db.collection('mundos').where('proximoEventoMs', '<=', ahoraMs).get();
    return q.docs.map((d) => ({
      mundoId: d.id,
      proximoEventoMs: d.get('proximoEventoMs') as number,
      ultimaAperturaMs: (d.get('ultimaAperturaMs') as number | undefined) ?? 0,
    }));
  }

  transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    const mundo = this.db.doc(`mundos/${mundoId}`);
    return this.db.runTransaction(async (t) => {
      const adaptador: TransaccionMundo = {
        leerMensajesRecientes: async (ruta, limite) => {
          const q = await t.get(this.db.collection(`mundos/${mundoId}/${ruta}`).orderBy('visibleDesde', 'desc').limit(limite));
          return q.docs.reverse().map((d) => ({
            de: d.get('de') as 'jugador' | 'persona',
            texto: String(d.get('texto')),
            ...(typeof d.get('txMs') === 'number' ? { txMs: d.get('txMs') as number } : {}),
            ...(d.get('deId') ? { deId: String(d.get('deId')) } : {}),
            ...(d.get('deNombre') ? { deNombre: String(d.get('deNombre')) } : {}),
          }));
        },
        leerComando: async (id) => {
          const d = await t.get(mundo.collection('comandos').doc(id));
          if (!d.exists) return undefined;
          const x = d.data() as { respuesta: string; procesadoEn: number };
          return { idempotencia: id, respuesta: JSON.parse(x.respuesta) as Json, procesadoEn: x.procesadoEn };
        },
        leerNucleo: async () => {
          const d = await t.get(mundo.collection('nucleo').doc('actual'));
          if (!d.exists) return undefined;
          const x = d.data() as { version: number; datos: string; huellas: Record<string, string> };
          return { guardado: { version: x.version, nucleo: JSON.parse(x.datos) as unknown }, huellas: x.huellas };
        },
        guardar: async (c: CambiosDelMundo) => {
          if (c.miembros || c.meta) {
            t.set(mundo, { ...(c.miembros ? { miembros: [...c.miembros] } : {}), ...(c.meta ?? {}) }, { merge: true });
          }
          t.set(mundo.collection('nucleo').doc('actual'), {
            version: c.nucleo.version,
            datos: JSON.stringify(c.nucleo.nucleo),
            huellas: c.huellas,
          });
          for (const p of c.escribir) t.set(this.db.doc(`mundos/${mundoId}/${p.ruta}`), p.datos as Record<string, unknown>);
          for (const ruta of c.borrar) t.delete(this.db.doc(`mundos/${mundoId}/${ruta}`));
          for (const a of c.anexos) {
            const datos: Record<string, unknown> = { ...a.datos };
            for (const campo of a.marcasDeTiempo ?? []) datos[campo] = Timestamp.fromMillis(datos[campo] as number);
            t.set(a.ruta ? this.db.doc(`mundos/${mundoId}/${a.ruta}`) : mundo.collection('anexos').doc(), datos);
          }
          for (const s of c.salida) t.set(mundo.collection('salida').doc(), s as Record<string, unknown>);
          t.set(mundo.collection('comandos').doc(c.comando.idempotencia), {
            respuesta: JSON.stringify(c.comando.respuesta),
            procesadoEn: c.comando.procesadoEn,
          });
        },
      };
      return fn(adaptador);
    });
  }
}
