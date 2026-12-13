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
import type { Firestore } from 'firebase-admin/firestore';
import type { Json } from '@light-delay/motor';
import type { CambiosDelMundo, RepositorioMundo, TransaccionMundo } from '../../puertos/repositorioMundo.js';

export class RepositorioFirestore implements RepositorioMundo {
  constructor(private readonly db: Firestore) {}

  transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    const mundo = this.db.doc(`mundos/${mundoId}`);
    return this.db.runTransaction(async (t) => {
      const adaptador: TransaccionMundo = {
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
          if (c.miembros) t.set(mundo, { miembros: [...c.miembros] });
          t.set(mundo.collection('nucleo').doc('actual'), {
            version: c.nucleo.version,
            datos: JSON.stringify(c.nucleo.nucleo),
            huellas: c.huellas,
          });
          for (const p of c.escribir) t.set(this.db.doc(`mundos/${mundoId}/${p.ruta}`), p.datos as Record<string, unknown>);
          for (const ruta of c.borrar) t.delete(this.db.doc(`mundos/${mundoId}/${ruta}`));
          for (const a of c.anexos) t.set(mundo.collection('anexos').doc(), a as Record<string, unknown>);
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
