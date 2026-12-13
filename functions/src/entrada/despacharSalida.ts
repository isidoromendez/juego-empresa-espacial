import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { NotificadorFcm } from '../adaptadores/firestore/notificadorFcm.js';
import { baseDeDatos } from '../adaptadores/firestore/baseDeDatos.js';
import { RegistroFirestore } from '../adaptadores/firestore/registroFirestore.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';
import { despacharAviso } from '../aplicacion/avisos.js';

/** Cada ítem nuevo de la bandeja de salida de un mundo: si corresponde, un push. Se marca para no repetir. */
export const despacharSalida = onDocumentCreated({ region: 'us-central1', document: 'mundos/{mundoId}/salida/{id}', memory: '256MiB' }, async (evento) => {
  const snap = evento.data;
  if (!snap) return;
  const db = baseDeDatos();
  const reclamado = await db.runTransaction(async (tx) => {
    const d = await tx.get(snap.ref);
    if (d.get('despachado') === true) return false;
    tx.update(snap.ref, { despachado: true });
    return true;
  });
  if (!reclamado) return;
  const resultado = await despacharAviso(
    { registro: new RegistroFirestore(db), notificador: new NotificadorFcm() },
    evento.params.mundoId,
    snap.data() as { tipo?: string; datos?: Record<string, unknown> | null },
    relojDelSistema.ahora().getTime(),
  );
  await snap.ref.update({ resultado });
});
