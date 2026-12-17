/**
 * Rutas entre sitios (propuesta): de dónde a dónde puede viajar una nave con un pedido y cómo se planifica
 * la trayectoria. Hoy Tierra → Luna y Luna → Tierra; un sitio nuevo suma sus rutas a `RUTAS`.
 * Funciones puras.
 */
import { BASE_SELENE, PUERTO_ESPACIAL, type Sitio } from './lugares.js';
import type { Activo } from './nucleo.js';
import { planificarViajeALaLuna, planificarViajeALaTierra, type Trayectoria } from './trayectoria.js';

export interface Ruta {
  readonly origen: Sitio;
  readonly destino: Sitio;
  /** Trayectoria de un viaje que sale en `salidaMs`. */
  readonly planificar: (salidaMs: number) => Trayectoria;
}

export const RUTAS: readonly Ruta[] = [
  { origen: 'tierra', destino: 'luna', planificar: (salidaMs) => planificarViajeALaLuna({ salidaMs }) },
  { origen: 'luna', destino: 'tierra', planificar: (salidaMs) => planificarViajeALaTierra({ salidaMs }) },
];

export const rutaEntre = (origen: Sitio, destino: Sitio): Ruta | undefined => RUTAS.find((r) => r.origen === origen && r.destino === destino);

/** Ubicación fija de la nave cuando está en un sitio. */
export const UBICACION_DEL_SITIO = { tierra: PUERTO_ESPACIAL, luna: BASE_SELENE } as const;

/** Dónde está parada una nave (`null` si viaja o está en mantenimiento). */
export function sitioDeActivo(a: Activo): Sitio | null {
  if (a.estado === 'en-tierra') return 'tierra';
  if (a.estado === 'en-luna') return 'luna';
  return null;
}
