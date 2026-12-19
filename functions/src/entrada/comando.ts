import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { ModeloGemini } from '../juego/adaptadores/genkit/modeloGemini.js';
import { ErrorDeComando, ejecutarComando } from '../juego/aplicacion/ejecutarComando.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { CuotaFirestore } from '../juego/adaptadores/firestore/cuotaFirestore.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { RepositorioFirestore } from '../juego/adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../juego/adaptadores/huella/sha256.js';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Única puerta de entrada de los comandos del jugador (docs/arquitectura-backend.md, sección 2).
 *  App Check obligatorio: solo la PWA real puede llamarla. */
export const comando = onCall(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], enforceAppCheck: true, memory: '512MiB', timeoutSeconds: 30, concurrency: 80, minInstances: 0 },
  async (peticion) => {
    const db = baseDeDatos();
    try {
      return await ejecutarComando(peticion.auth?.uid, peticion.data, {
        reloj: relojDelSistema,
        repositorio: new RepositorioConProveedor(new RepositorioFirestore(db), new RepositorioDePersonasFirestore(db), () => relojDelSistema.ahora().getTime()),
        huella: huellaSha256,
        cuota: new CuotaFirestore(db),
        avisos: { registro: new RegistroFirestore(db), notificador: new NotificadorFcm() },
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
