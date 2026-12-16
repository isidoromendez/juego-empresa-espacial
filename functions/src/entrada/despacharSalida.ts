import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { BandejaFirestore } from '../adaptadores/firestore/bandejaFirestore.js';
import { NotificadorFcm } from '../adaptadores/firestore/notificadorFcm.js';
import { baseDeDatos } from '../adaptadores/firestore/baseDeDatos.js';
import { RegistroFirestore } from '../adaptadores/firestore/registroFirestore.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';
import { despacharCola } from '../aplicacion/avisos.js';

/**
 * Cada ítem nuevo de la bandeja de salida de un mundo: se procesa la cola de ese mundo. Si corresponde sale una
 * notificación con todo lo que esperaba; si no (silencio, tope del día, intervalo), queda en la cola para el barrido.
 */
export const despacharSalida = onDocumentCreated({ region: 'us-central1', document: 'mundos/{mundoId}/salida/{id}', memory: '256MiB' }, async (evento) => {
  const db = baseDeDatos();
  const r = await despacharCola(
    { registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) },
    evento.params.mundoId,
    relojDelSistema.ahora().getTime(),
  );
  console.log(JSON.stringify({ despacharSalida: evento.params.mundoId, ...r }));
});
