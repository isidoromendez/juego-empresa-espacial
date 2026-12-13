import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp, getApps } from 'firebase-admin/app';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { ModeloGemini } from '../adaptadores/genkit/modeloGemini.js';
import { ErrorDeComando, ejecutarComando } from '../aplicacion/ejecutarComando.js';
import { CuotaFirestore } from '../adaptadores/firestore/cuotaFirestore.js';
import { RepositorioFirestore } from '../adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Única puerta de entrada de los comandos del jugador (docs/arquitectura-backend.md, sección 2).
 *  App Check obligatorio: solo la PWA real puede llamarla. */
export const comando = onCall(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], enforceAppCheck: true, memory: '512MiB', timeoutSeconds: 30, concurrency: 80, minInstances: 0 },
  async (peticion) => {
    if (getApps().length === 0) initializeApp();
    try {
      return await ejecutarComando(peticion.auth?.uid, peticion.data, {
        reloj: relojDelSistema,
        repositorio: new RepositorioFirestore(getFirestore()),
        huella: huellaSha256,
        cuota: new CuotaFirestore(getFirestore()),
        modelo: new ModeloGemini(() => GEMINI_API_KEY.value()),
      });
    } catch (e) {
      if (e instanceof ErrorDeComando) {
        const codigo = { 'no-autenticado': 'unauthenticated', 'pedido-invalido': 'invalid-argument', 'sin-partida': 'failed-precondition' } as const;
        throw new HttpsError(codigo[e.codigo], e.message);
      }
      throw e;
    }
  },
);
