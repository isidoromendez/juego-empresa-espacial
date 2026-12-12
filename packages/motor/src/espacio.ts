/**
 * Espacio: ubicaciones, posiciones y demora de señal (Δt = distancia / c).
 *
 * Todo se calcula en un sistema geocéntrico inercial (ejes EQJ: ecuador y
 * equinoccio J2000, el que usa astronomy-engine), en kilómetros. La fecha de
 * las efemérides es la del juego (fecha real + 44 años). Funciones puras: el
 * instante real entra por parámetro.
 */
import * as Astronomy from 'astronomy-engine';
import { aInstanteJuego } from './tiempo.js';

export type Vec3 = readonly [number, number, number];

export const VELOCIDAD_LUZ_KM_S = 299792.458;
export const KM_POR_UA = 149597870.7;
export const RADIO_TIERRA_KM = 6378.137;
export const RADIO_LUNA_KM = 1737.4;
const MU_TIERRA = 398600.4418; // km³/s²
const MU_LUNA = 4902.800066; // km³/s²
const OBLICUIDAD_J2000 = (23.4392911 * Math.PI) / 180;

/** Órbita circular alrededor de la Tierra o de la Luna, en ejes EQJ. */
export interface OrbitaCircular {
  readonly altitudKm: number;
  readonly inclinacionGrados: number;
  /** Longitud del nodo ascendente (Ω). */
  readonly nodoGrados: number;
  /** Posición en la órbita (ángulo desde el nodo) en el instante `epocaMs`. */
  readonly faseGrados: number;
  /** Instante real (ms) en que la nave estaba en `faseGrados`. */
  readonly epocaMs: number;
}

export type Ubicacion =
  /** Superficie terrestre (latitud y longitud geodésicas, altura sobre el elipsoide en metros). */
  | { readonly tipo: 'tierra'; readonly latitudGrados: number; readonly longitudGrados: number; readonly alturaM?: number }
  | ({ readonly tipo: 'orbita-terrestre' } & OrbitaCircular)
  /** Superficie lunar (latitud y longitud selenográficas; sin libración, ver `posicionKm`). */
  | { readonly tipo: 'luna'; readonly latitudGrados: number; readonly longitudGrados: number }
  | ({ readonly tipo: 'orbita-lunar' } & OrbitaCircular)
  /** En tránsito: posición geocéntrica explícita (la calculan las trayectorias, PR 1.5). */
  | { readonly tipo: 'transito'; readonly posicionKm: Vec3 };

const aRad = (g: number) => (g * Math.PI) / 180;

function sumar(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function restar(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function escalar(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
function punto(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cruz(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norma(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
function unitario(a: Vec3): Vec3 {
  return escalar(a, 1 / norma(a));
}

function enKm(v: { x: number; y: number; z: number }): Vec3 {
  return [v.x * KM_POR_UA, v.y * KM_POR_UA, v.z * KM_POR_UA];
}

function fechaJuego(msReal: number): Date {
  return new Date(aInstanteJuego(msReal));
}

/** Cuerpos del sistema solar disponibles (los que ve el jugador). */
export type Cuerpo = 'luna' | 'sol' | 'mercurio' | 'venus' | 'marte' | 'jupiter' | 'saturno' | 'urano' | 'neptuno';

const CUERPOS: Record<Cuerpo, Astronomy.Body> = {
  luna: Astronomy.Body.Moon,
  sol: Astronomy.Body.Sun,
  mercurio: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  marte: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  saturno: Astronomy.Body.Saturn,
  urano: Astronomy.Body.Uranus,
  neptuno: Astronomy.Body.Neptune,
};

/** Posición geocéntrica (centro de la Tierra) del cuerpo, en km, en la fecha del juego. */
export function posicionCuerpoKm(cuerpo: Cuerpo, msReal: number): Vec3 {
  return enKm(Astronomy.GeoVector(CUERPOS[cuerpo], fechaJuego(msReal), false));
}

/** Posición en una órbita circular (kepleriana, sin perturbaciones) respecto del cuerpo central. */
function posicionEnOrbita(o: OrbitaCircular, radioCuerpoKm: number, mu: number, msReal: number): Vec3 {
  const a = radioCuerpoKm + o.altitudKm;
  const periodoS = 2 * Math.PI * Math.sqrt((a * a * a) / mu);
  const theta = aRad(o.faseGrados) + (2 * Math.PI * ((msReal - o.epocaMs) / 1000)) / periodoS;
  const i = aRad(o.inclinacionGrados);
  const nodo = aRad(o.nodoGrados);
  const xp = a * Math.cos(theta);
  const yp = a * Math.sin(theta);
  // Giro de inclinación (eje x) y después del nodo (eje z).
  const y1 = yp * Math.cos(i);
  const z1 = yp * Math.sin(i);
  return [xp * Math.cos(nodo) - y1 * Math.sin(nodo), xp * Math.sin(nodo) + y1 * Math.cos(nodo), z1];
}

/** Período orbital en segundos de una órbita circular a esa altitud. */
export function periodoOrbitalSegundos(centro: 'tierra' | 'luna', altitudKm: number): number {
  const a = (centro === 'tierra' ? RADIO_TIERRA_KM : RADIO_LUNA_KM) + altitudKm;
  return 2 * Math.PI * Math.sqrt((a * a * a) / (centro === 'tierra' ? MU_TIERRA : MU_LUNA));
}

/**
 * Punto de la superficie lunar en ejes EQJ, relativo al centro de la Luna.
 * Aproximación: la Luna siempre muestra la misma cara; longitud 0 y latitud 0
 * apuntan a la Tierra y el norte lunar coincide con el norte eclíptico. Se
 * ignora la libración (hasta ~8° en longitud), que no cambia Δt de forma notable.
 */
function superficieLunar(latitudGrados: number, longitudGrados: number, lunaGeocentricaKm: Vec3): Vec3 {
  const haciaTierra = unitario(escalar(lunaGeocentricaKm, -1));
  const norteEcl: Vec3 = [0, -Math.sin(OBLICUIDAD_J2000), Math.cos(OBLICUIDAD_J2000)];
  const norte = unitario(restar(norteEcl, escalar(haciaTierra, punto(norteEcl, haciaTierra))));
  const este = cruz(norte, haciaTierra);
  const lat = aRad(latitudGrados);
  const lon = aRad(longitudGrados);
  const p = sumar(
    sumar(escalar(haciaTierra, Math.cos(lat) * Math.cos(lon)), escalar(este, Math.cos(lat) * Math.sin(lon))),
    escalar(norte, Math.sin(lat)),
  );
  return escalar(p, RADIO_LUNA_KM);
}

/** Posición geocéntrica (EQJ, km) de una ubicación en un instante real. */
export function posicionKm(u: Ubicacion, msReal: number): Vec3 {
  switch (u.tipo) {
    case 'tierra': {
      const obs = new Astronomy.Observer(u.latitudGrados, u.longitudGrados, u.alturaM ?? 0);
      return enKm(Astronomy.ObserverVector(fechaJuego(msReal), obs, false));
    }
    case 'orbita-terrestre':
      return posicionEnOrbita(u, RADIO_TIERRA_KM, MU_TIERRA, msReal);
    case 'luna':
      return sumar(posicionCuerpoKm('luna', msReal), superficieLunar(u.latitudGrados, u.longitudGrados, posicionCuerpoKm('luna', msReal)));
    case 'orbita-lunar':
      return sumar(posicionCuerpoKm('luna', msReal), posicionEnOrbita(u, RADIO_LUNA_KM, MU_LUNA, msReal));
    case 'transito':
      return u.posicionKm;
  }
}

export function distanciaKm(a: Ubicacion, b: Ubicacion, msReal: number): number {
  return norma(restar(posicionKm(a, msReal), posicionKm(b, msReal)));
}

/** Δt: segundos que tarda la luz entre dos ubicaciones en ese instante. */
export function demoraSenialSegundos(a: Ubicacion, b: Ubicacion, msReal: number): number {
  return distanciaKm(a, b, msReal) / VELOCIDAD_LUZ_KM_S;
}
