import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp, getApps } from 'firebase-admin/app';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { ErrorDeComando, ejecutarComando } from '../aplicacion/ejecutarComando.js';
import { RepositorioFirestore } from '../adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';

/** Única puerta de entrada de los comandos del jugador (docs/arquitectura-backend.md, sección 2).
 *  App Check obligatorio: solo la PWA real puede llamarla. */
export const comando = onCall(
  { region: 'us-central1', enforceAppCheck: true, memory: '512MiB', timeoutSeconds: 30, concurrency: 80, minInstances: 0 },
  async (peticion) => {
    if (getApps().length === 0) initializeApp();
    try {
      return await ejecutarComando(peticion.auth?.uid, peticion.data, {
        reloj: relojDelSistema,
        repositorio: new RepositorioFirestore(getFirestore()),
        huella: huellaSha256,
      });
    } catch (e) {
      if (e instanceof ErrorDeComando) {
        throw new HttpsError(e.codigo === 'no-autenticado' ? 'unauthenticated' : 'invalid-argument', e.message);
      }
      throw e;
    }
  },
);
