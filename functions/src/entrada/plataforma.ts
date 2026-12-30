import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { PlataformaFirestore } from '../juego/adaptadores/firestore/plataformaFirestore.js';
import type { EstadoDePlataforma } from '../juego/puertos/plataforma.js';
import { RelojConDesfase } from './relojDeAdministrador.js';

export const MENSAJE_DE_PLATAFORMA_DETENIDA = 'La plataforma está en pausa por ahora. Tu empresa queda como estaba y sigue cuando vuelva.';

/**
 * Cada pieza que hace trabajo (los comandos, la IA, el segundo plano, los avisos, la limpieza) lee el estado en cada invocación, sin caché:
 * así una instancia que quedó viva no sigue trabajando después de que se detuvo la plataforma, ni usa una pausa vieja al reanudar.
 * Si no se puede leer el estado, no se trabaja (ante la duda, apagado).
 */
export async function estadoDeLaPlataforma(db: Firestore): Promise<EstadoDePlataforma> {
  return new PlataformaFirestore(db).leer();
}

/** Para los que atienden a jugadores: se niega si la plataforma está detenida y devuelve la pausa acumulada para armar el reloj del mundo. */
export async function exigirPlataformaActiva(db: Firestore): Promise<EstadoDePlataforma> {
  const e = await estadoDeLaPlataforma(db);
  if (e.estado === 'detenida') throw new HttpsError('failed-precondition', MENSAJE_DE_PLATAFORMA_DETENIDA, { codigo: 'plataforma-detenida' });
  return e;
}

/** La hora del mundo de todos: la real menos el tiempo que la plataforma estuvo detenida. */
export const relojDeLaPlataforma = (e: EstadoDePlataforma): RelojConDesfase => new RelojConDesfase(0, e.pausaAcumuladaMs);
