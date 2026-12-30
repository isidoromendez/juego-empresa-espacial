import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { lookup } from 'node:dns/promises';
import { PedidoIA, type RespuestaIA } from '@light-delay/modelo';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { guardarIADelJugador } from './iaDelJugador.js';
import { esAdministradorPorUid } from './relojDeAdministrador.js';
import { iaPorJugador } from './iaPorJugador.js';
import { exigirPlataformaActiva } from './plataforma.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/**
 * Donde el jugador carga o borra su API key de IA. Es una función aparte de `comando`: la key no pasa por el registro de comandos ni
 * por las respuestas guardadas por idempotencia. Antes de guardar, se prueba con una llamada mínima al proveedor.
 */
export const ia = onCall({ region: 'us-central1', secrets: [GEMINI_API_KEY], enforceAppCheck: true, memory: '256MiB', timeoutSeconds: 90, concurrency: 20, minInstances: 0 }, async (peticion): Promise<RespuestaIA> => {
  const uid = peticion.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Primero ingresá.');
  const parseado = PedidoIA.safeParse(peticion.data);
  if (!parseado.success) throw new HttpsError('invalid-argument', 'Pedido inválido.');
  const { repo } = iaPorJugador(baseDeDatos(), () => GEMINI_API_KEY.value());
  if (parseado.data.tipo !== 'estado') await exigirPlataformaActiva(baseDeDatos());
  if (parseado.data.tipo === 'estado') return { tipo: 'estado', esAdministrador: await esAdministradorPorUid(baseDeDatos(), uid) };
  try {
    return await guardarIADelJugador({ repo, ahora: () => Date.now(), resolver: async (h) => (await lookup(h, { all: true })).map((r) => r.address) }, uid, parseado.data);
  } catch (e) {
    throw new HttpsError('failed-precondition', (e as Error).message);
  }
});
