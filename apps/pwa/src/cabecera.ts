/** Lo que dice la cabecera (docs/ui.md): el nombre de la empresa del jugador y, más chico y en gris, Light Delay.
 *  Mientras no hay empresa (ingreso, empresa nueva) la marca del juego queda como título. */
export const NOMBRE_DEL_JUEGO = 'Light Delay';

export interface TextoDeCabecera {
  /** Lo principal, arriba a la izquierda. */
  titulo: string;
  /** La marca del juego debajo del título; `null` cuando el título ya es la marca. */
  marca: string | null;
}

export function textoDeCabecera(nombreDeEmpresa: unknown): TextoDeCabecera {
  const nombre = typeof nombreDeEmpresa === 'string' ? nombreDeEmpresa.trim() : '';
  return nombre === '' ? { titulo: NOMBRE_DEL_JUEGO, marca: null } : { titulo: nombre, marca: NOMBRE_DEL_JUEGO };
}
