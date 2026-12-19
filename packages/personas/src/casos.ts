/**
 * Casos no cubiertos (paso 9; **propuesta**, docs/decisiones.md): cuando, al leer lo que le pasó, un miembro
 * encuentra algo que ninguna familia de posturas cubre, la IA puede dejar constancia para que Isidoro y Claude lo
 * procesen **fuera del juego** (y decidan si merece una familia nueva). El caso es **abstracto y anónimo**: se
 * describe solo con piezas de un catálogo cerrado, sin texto libre, sin nombres, montos ni conversaciones, y no
 * lleva ninguna pista del mundo ni del jugador. Lo único que se cuenta, del lado del servidor, es en cuántos
 * mundos distintos apareció lo mismo. Pura: este módulo solo valida y arma la clave.
 */

/** (propuesta) El catálogo. Chico a propósito: el objetivo es que los casos se repitan y se puedan contar. */
export const AREAS_DE_CASO = ['pedidos', 'comunicacion', 'riesgo', 'gente', 'plata', 'naves', 'otra'] as const;
export const DISPARADORES_DE_CASO = ['cliente', 'ruta', 'monto', 'plazo', 'persona', 'nave', 'carga', 'clima-espacial', 'otro'] as const;
export const CAMBIOS_DE_CASO = ['nivel-de-consulta', 'umbral-de-monto', 'prioridad-del-aviso', 'frecuencia-del-parte', 'prioridad-de-trabajo', 'otro'] as const;

export interface CasoNoCubierto {
  readonly area: (typeof AREAS_DE_CASO)[number];
  readonly disparador: (typeof DISPARADORES_DE_CASO)[number];
  readonly cambio: (typeof CAMBIOS_DE_CASO)[number];
}

const esDe = <T extends readonly string[]>(lista: T, x: unknown): x is T[number] => typeof x === 'string' && (lista as readonly string[]).includes(x);

/** El caso si cada pieza está en el catálogo; `null` si no (nada de texto libre se cuela). */
export function casoValido(x: { readonly area?: unknown; readonly disparador?: unknown; readonly cambio?: unknown }): CasoNoCubierto | null {
  return esDe(AREAS_DE_CASO, x.area) && esDe(DISPARADORES_DE_CASO, x.disparador) && esDe(CAMBIOS_DE_CASO, x.cambio) ? { area: x.area, disparador: x.disparador, cambio: x.cambio } : null;
}

/** Clave estable del caso: `area|disparador|cambio`. */
export const claveDeCaso = (c: CasoNoCubierto): string => `${c.area}|${c.disparador}|${c.cambio}`;
