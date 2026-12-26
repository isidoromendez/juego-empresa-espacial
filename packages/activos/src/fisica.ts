/**
 * Física de un vehículo con motor químico: la ecuación del cohete (Tsiolkovsky). Todo en SI: metros por segundo,
 * kilogramos y segundos. Funciones puras. Es lo único que el proveedor de activos necesita saber del movimiento: dónde y
 * cuándo es del motor del juego.
 */
export const G0 = 9.80665;

export const velocidadDeEscape = (ispS: number): number => ispS * G0;

/** Delta V que da quemar `propelenteKg` con el vehículo ya cargado (masa seca más carga) en `masaSecaYCargaKg`. */
export function deltaVDisponible(args: { readonly ispS: number; readonly masaSecaYCargaKg: number; readonly propelenteKg: number }): number {
  const { ispS, masaSecaYCargaKg, propelenteKg } = args;
  if (masaSecaYCargaKg <= 0 || propelenteKg <= 0) return 0;
  return velocidadDeEscape(ispS) * Math.log((masaSecaYCargaKg + propelenteKg) / masaSecaYCargaKg);
}

/** Propelente que hay que quemar para lograr `deltaVMs` con esa masa seca y carga (lo que se pone en el tanque es esto, no más). */
export function propelenteParaDeltaV(args: { readonly ispS: number; readonly masaSecaYCargaKg: number; readonly deltaVMs: number }): number {
  const { ispS, masaSecaYCargaKg, deltaVMs } = args;
  if (deltaVMs <= 0) return 0;
  return masaSecaYCargaKg * (Math.exp(deltaVMs / velocidadDeEscape(ispS)) - 1);
}

/** Cuánta carga puede llevar para ese delta V con el propelente que tiene y la bodega que tiene (la menor de las dos). 0 si ni vacío llega. */
export function cargaMaximaParaDeltaV(args: { readonly ispS: number; readonly masaSecaKg: number; readonly propelenteKg: number; readonly bodegaKg: number; readonly deltaVMs: number }): number {
  const { ispS, masaSecaKg, propelenteKg, bodegaKg, deltaVMs } = args;
  if (propelenteKg <= 0 || deltaVMs <= 0) return Math.max(0, bodegaKg);
  // Masa seca + carga máxima para la que el propelente alcanza: (ms + c) * (e^(dv/ve) - 1) = prop.
  const masaMaxima = propelenteKg / (Math.exp(deltaVMs / velocidadDeEscape(ispS)) - 1);
  return Math.max(0, Math.min(bodegaKg, masaMaxima - masaSecaKg));
}
