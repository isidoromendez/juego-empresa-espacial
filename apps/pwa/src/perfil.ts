/** Datos mínimos de una cuenta de Google que usamos para armar el perfil. */
export interface CuentaGoogle {
  displayName: string | null;
  email: string | null;
}

/** Lo que la PWA escribe en `usuarios/{uid}` la primera vez que alguien entra.
 *  `plan` y `mundos` los agrega el servidor; las reglas impiden que el cliente los escriba. */
export interface PerfilInicial {
  nombre: string;
  zonaHoraria: string;
}

export const NOMBRE_MAX = 80;
export const ZONA_MAX = 64;
const NOMBRE_POR_DEFECTO = 'Dueño';
const ZONA_POR_DEFECTO = 'UTC';

export function perfilInicial(cuenta: CuentaGoogle, zonaHoraria: string | undefined): PerfilInicial {
  const delMail = cuenta.email?.split('@')[0]?.trim();
  const nombre = (cuenta.displayName?.trim() || delMail || NOMBRE_POR_DEFECTO).slice(0, NOMBRE_MAX);
  const zona = zonaHoraria?.trim() ? zonaHoraria.trim().slice(0, ZONA_MAX) : ZONA_POR_DEFECTO;
  return { nombre, zonaHoraria: zona };
}
