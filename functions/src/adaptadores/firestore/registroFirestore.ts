import { type Firestore } from 'firebase-admin/firestore';
import type { Dispositivo, RegistroDeAvisos } from '../../puertos/avisos.js';

/** `usuarios/{uid}/dispositivos/*` (los escribe la PWA) y `usuarios/{uid}/avisosDia/{día}` (solo el servidor). */
export class RegistroFirestore implements RegistroDeAvisos {
  constructor(private readonly db: Firestore) {}
  async dispositivos(uid: string): Promise<readonly Dispositivo[]> {
    const q = await this.db.collection(`usuarios/${uid}/dispositivos`).get();
    return q.docs.flatMap((d) => (typeof d.get('token') === 'string' ? [{ id: d.id, token: String(d.get('token')) }] : []));
  }
  async quitar(uid: string, dispositivoId: string): Promise<void> {
    await this.db.doc(`usuarios/${uid}/dispositivos/${dispositivoId}`).delete();
  }
  async zonaHoraria(uid: string): Promise<string | null> {
    const d = await this.db.doc(`usuarios/${uid}`).get();
    const z = d.get('zonaHoraria');
    return typeof z === 'string' ? z : null;
  }
  reservarDelDia(uid: string, dia: string, limite: number): Promise<boolean> {
    const ref = this.db.doc(`usuarios/${uid}/avisosDia/${dia}`);
    return this.db.runTransaction(async (tx) => {
      const n = ((await tx.get(ref)).data()?.['enviados'] as number | undefined) ?? 0;
      if (n >= limite) return false;
      tx.set(ref, { enviados: n + 1 }, { merge: true });
      return true;
    });
  }
}
