import { type Firestore, FieldValue } from 'firebase-admin/firestore';
import type { CuotaIA } from '../../puertos/cuotaIA.js';
import type { TipoTrabajoIA, UsoIA } from '../../puertos/modeloIA.js';

/** Contador en `usuarios/{uid}/usoIA/{día}` (solo el servidor lo toca: las reglas lo niegan). */
export class CuotaFirestore implements CuotaIA {
  constructor(private readonly db: Firestore) {}
  private ref(uid: string, dia: string) {
    return this.db.doc(`usuarios/${uid}/usoIA/${dia}`);
  }
  reservar(uid: string, dia: string, limite: number): Promise<boolean> {
    const ref = this.ref(uid, dia);
    return this.db.runTransaction(async (tx) => {
      const n = ((await tx.get(ref)).data()?.['llamadas'] as number | undefined) ?? 0;
      if (n >= limite) return false;
      tx.set(ref, { llamadas: n + 1 }, { merge: true });
      return true;
    });
  }
  async devolver(uid: string, dia: string): Promise<void> {
    await this.ref(uid, dia).set({ llamadas: FieldValue.increment(-1) }, { merge: true });
  }
  reservarDeMiembro(uid: string, dia: string, personaId: string, limite: number): Promise<boolean> {
    const ref = this.ref(uid, dia);
    return this.db.runTransaction(async (tx) => {
      const n = ((await tx.get(ref)).data()?.['llamadasPorMiembro']?.[personaId] as number | undefined) ?? 0;
      if (n >= limite) return false;
      tx.set(ref, { llamadasPorMiembro: { [personaId]: n + 1 } }, { merge: true });
      return true;
    });
  }
  async devolverDeMiembro(uid: string, dia: string, personaId: string): Promise<void> {
    await this.ref(uid, dia).set({ llamadasPorMiembro: { [personaId]: FieldValue.increment(-1) } }, { merge: true });
  }
  async reiniciarMiembros(uid: string, dia: string): Promise<void> {
    const ref = this.ref(uid, dia);
    if ((await ref.get()).exists) await ref.update({ llamadasPorMiembro: FieldValue.delete() });
  }
  async registrar(uid: string, dia: string, tarea: TipoTrabajoIA, uso: UsoIA): Promise<void> {
    await this.ref(uid, dia).set(
      { tokensEntrada: FieldValue.increment(uso.tokensEntrada), tokensSalida: FieldValue.increment(uso.tokensSalida), ms: FieldValue.increment(uso.ms), porTarea: { [tarea]: FieldValue.increment(1) } },
      { merge: true },
    );
  }
}
