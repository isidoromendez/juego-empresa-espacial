/** Identificador del mundo de una persona. PROPUESTA: por ahora un mundo por persona, con el uid. */
export const mundoDe = (uid: string): string => `m-${uid}`;

/** La empresa del jugador dentro de su mundo. */
export const EMPRESA_DEL_JUGADOR = 'e-jugador';
