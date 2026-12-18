/** Identificador del mundo de una persona. PROPUESTA: por ahora un mundo por persona, con el uid. */
export const mundoDe = (uid: string): string => `m-${uid}`;

/** Al revés: el uid del jugador a quien pertenece un mundo (`null` si el id no tiene la forma de `mundoDe`). */
export const uidDeMundo = (mundoId: string): string | null => (mundoId.startsWith('m-') && mundoId.length > 2 ? mundoId.slice(2) : null);

/** La empresa del jugador dentro de su mundo. */
export const EMPRESA_DEL_JUGADOR = 'e-jugador';

/** (propuesta) Puestos que se pueden publicar; el motor tiene la misma lista y un test las compara. */
export const PUESTOS_CONTRATABLES = ['Piloto', 'Mecánico', 'Gerente de operaciones'] as const;
