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
  reservar(uid: string, dia: string, ahoraMs: number, limite: number, intervaloMs: number): Promise<'reservado' | 'tope' | 'espera'> {
    return this.contar(uid, dia, ahoraMs, limite, intervaloMs, 'enviados', 'ultimoEnMs');
  }

  reservarEmergencia(uid: string, dia: string, ahoraMs: number, limite: number, intervaloMs: number): Promise<'reservado' | 'tope' | 'espera'> {
    return this.contar(uid, dia, ahoraMs, limite, intervaloMs, 'emergencias', 'ultimaEmergenciaEnMs');
  }

  private contar(uid: string, dia: string, ahoraMs: number, limite: number, intervaloMs: number, campoN: string, campoUltimo: string): Promise<'reservado' | 'tope' | 'espera'> {
    const ref = this.db.doc(`usuarios/${uid}/avisosDia/${dia}`);
    return this.db.runTransaction(async (tx) => {
      const d = (await tx.get(ref)).data();
      const n = (d?.[campoN] as number | undefined) ?? 0;
      const ultimo = (d?.[campoUltimo] as number | undefined) ?? 0;
      if (n >= limite) return 'tope';
      if (ahoraMs - ultimo < intervaloMs) return 'espera';
      tx.set(ref, { [campoN]: n + 1, [campoUltimo]: ahoraMs }, { merge: true });
      return 'reservado';
    });
  }
}
