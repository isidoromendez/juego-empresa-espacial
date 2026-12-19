import { type CasoNoCubierto, claveDeCaso } from '@light-delay/personas';
import { type Firestore } from 'firebase-admin/firestore';
import { type BandejaDeCasos, MAX_CASOS_EN_BANDEJA } from '../../puertos/bandejaDeCasos.js';
import type { Huella } from '../../puertos/huella.js';

/**
 * `casosNoCubiertos/{clave}` con `{area, disparador, cambio, mundos, actualizadoMs}`; la clave es el caso mismo, así que no
 * hay nada que identifique a nadie. Para contar un mundo una sola vez se guarda la huella de `mundo|caso` en
 * `casosNoCubiertos/{clave}/contados/{huella}` (sin el id del mundo). Solo el servidor lo toca: las reglas lo niegan.
 */
export class BandejaDeCasosFirestore implements BandejaDeCasos {
  constructor(
    private readonly db: Firestore,
    private readonly huella: Huella,
  ) {}

  registrar(caso: CasoNoCubierto, mundoId: string, ahoraMs: number): Promise<boolean> {
    const clave = claveDeCaso(caso).replaceAll('|', '__');
    const ref = this.db.doc(`casosNoCubiertos/${clave}`);
    const contado = ref.collection('contados').doc(this.huella(`${mundoId}|${clave}`));
    return this.db.runTransaction(async (tx) => {
      const [actual, ya] = await Promise.all([tx.get(ref), tx.get(contado)]);
      if (ya.exists) return false;
      if (!actual.exists) {
        const cuantos = (await tx.get(this.db.collection('casosNoCubiertos').limit(MAX_CASOS_EN_BANDEJA))).size;
        if (cuantos >= MAX_CASOS_EN_BANDEJA) return false;
      }
      tx.set(ref, { ...caso, mundos: ((actual.data()?.['mundos'] as number | undefined) ?? 0) + 1, actualizadoMs: ahoraMs }, { merge: true });
      tx.set(contado, { enMs: ahoraMs });
      return true;
    });
  }
}
