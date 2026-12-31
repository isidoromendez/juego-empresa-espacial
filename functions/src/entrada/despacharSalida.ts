import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { BandejaFirestore } from '../juego/adaptadores/firestore/bandejaFirestore.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { despacharCola } from '../juego/aplicacion/avisos.js';
import { estadoDeLaPlataforma, relojDeLaPlataforma } from './plataforma.js';

/**
 * Cada ítem nuevo de la bandeja de salida de un mundo: se procesa la cola de ese mundo. Si corresponde sale una
 * notificación con todo lo que esperaba; si no (silencio, tope del día, intervalo), queda en la cola para el barrido.
 */
export const despacharSalida = onDocumentCreated({ region: 'us-central1', document: 'mundos/{mundoId}/salida/{id}', memory: '256MiB' }, async (evento) => {
  const db = baseDeDatos();
  const plataforma = await estadoDeLaPlataforma(db);
  if (plataforma.estado === 'detenida') return; // la cola queda como está hasta que se reanude
  const r = await despacharCola(
    { registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) },
    evento.params.mundoId,
    relojDeLaPlataforma(plataforma).ahora().getTime(),
  );
  console.log(JSON.stringify({ despacharSalida: evento.params.mundoId, ...r }));
});
