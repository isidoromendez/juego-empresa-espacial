/** Lugares fijos del mundo inicial (contenido a mano, cambiable). */

/** Puerto espacial de partida: Kourou (Guayana Francesa). */
export const PUERTO_ESPACIAL = { tipo: 'tierra', latitudGrados: 5.2, longitudGrados: -52.8 } as const;

/** Base de Selene Minerales, en el Mare Tranquillitatis (lado visible de la Luna). */
export const BASE_SELENE = { tipo: 'luna', latitudGrados: 8.5, longitudGrados: 31.4 } as const;

/**
 * Sitios entre los que viajan los pedidos. Hoy son dos; para sumar uno (Marte, una estación) se agrega acá,
 * su ubicación fija y sus rutas en `rutas.ts`.
 */
export type Sitio = 'tierra' | 'luna';

export const NOMBRE_DEL_SITIO: Readonly<Record<Sitio, string>> = { tierra: 'la Tierra', luna: 'la Luna' };
