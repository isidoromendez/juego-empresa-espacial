/**
 * Viaje Tierra–Luna: TLI desde una órbita baja, elipse de transferencia y LOI.
 *
 * Aproximación de cónicas empalmadas: la nave sigue una elipse kepleriana
 * alrededor de la Tierra cuyo perigeo es el punto de la TLI y que pasa por
 * donde va a estar la Luna al llegar (no por donde está al salir). El plano es
 * el de la órbita lunar. La llegada apunta al centro de la Luna y la LOI se
 * calcula como captura en una órbita circular baja. Sin perturbaciones del Sol
 * ni de la Luna durante el vuelo. Funciones puras.
 */
import {
  RADIO_LUNA_KM,
  RADIO_TIERRA_KM,
  posicionCuerpoKm,
  type Ubicacion,
  type Vec3,
} from './espacio.js';

const MU_TIERRA = 398600.4418; // km³/s²
const MU_LUNA = 4902.800066; // km³/s²
const HORA_MS = 3_600_000;

export const DURACION_VIAJE_POR_DEFECTO_MS = 72 * HORA_MS;
export const ALTITUD_LEO_POR_DEFECTO_KM = 300;
export const ALTITUD_ORBITA_LUNAR_POR_DEFECTO_KM = 100;

export interface PuntoDeTrayectoria {
  readonly tMs: number;
  readonly posicionKm: Vec3;
}

export interface Trayectoria {
  readonly salidaMs: number;
  readonly llegadaMs: number;
  /** Radio de la órbita baja de salida (centro de la Tierra al punto de la TLI), km. */
  readonly radioSalidaKm: number;
  readonly semiejeKm: number;
  readonly excentricidad: number;
  /** Dirección del perigeo (TLI) y del movimiento 90° después, en ejes EQJ. */
  readonly ejeP: Vec3;
  readonly ejeQ: Vec3;
  /** Anomalía verdadera al llegar a la Luna, radianes. */
  readonly anomaliaLlegadaRad: number;
  readonly deltaVTliKmS: number;
  readonly deltaVLoiKmS: number;
  /** Puntos de la trayectoria para dibujarla (la posición exacta sale de `posicionEnTrayectoria`). */
  readonly puntos: readonly PuntoDeTrayectoria[];
  /**
   * (propuesta) Viaje de vuelta, de la Luna a la Tierra: es la ida recorrida al revés en el tiempo
   * (una elipse kepleriana invertida sigue siendo una órbita posible). Los elementos orbitales son los
   * de la ida; `radioSalidaKm` es el radio de la órbita terrestre donde termina el viaje. Ausente = ida.
   */
  readonly inversa?: boolean;
}

export interface PedidoViaje {
  readonly salidaMs: number;
  readonly duracionMs?: number;
  readonly altitudLeoKm?: number;
  readonly altitudOrbitaLunarKm?: number;
  readonly cantidadDePuntos?: number;
}

const suma = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const resta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const por = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norma = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => por(a, 1 / norma(a));
const cruz = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Tiempo desde el perigeo hasta la anomalía verdadera `nu` (0 a π) en una elipse de semieje `a`. */
function tiempoDesdePerigeo(a: number, e: number, nu: number): number {
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  const M = E - e * Math.sin(E);
  return M / Math.sqrt(MU_TIERRA / (a * a * a));
}

/** Anomalía verdadera (0 a π) donde la elipse llega al radio `r`. */
function anomaliaEnRadio(a: number, e: number, r: number): number {
  const c = (a * (1 - e * e) / r - 1) / e;
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** Resuelve la ecuación de Kepler (Newton) para la anomalía excéntrica. */
function anomaliaExcentrica(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 30; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-13) break;
  }
  return E;
}

function posicionEnElipse(t: Pick<Trayectoria, 'semiejeKm' | 'excentricidad' | 'ejeP' | 'ejeQ'>, segundos: number): Vec3 {
  const { semiejeKm: a, excentricidad: e } = t;
  const E = anomaliaExcentrica(segundos * Math.sqrt(MU_TIERRA / (a * a * a)), e);
  const x = a * (Math.cos(E) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return suma(por(t.ejeP, x), por(t.ejeQ, y));
}

/** Posición geocéntrica (EQJ, km) de la nave en el instante `ms`, entre la salida y la llegada. */
export function posicionEnTrayectoria(t: Trayectoria, ms: number): Vec3 {
  const clamp = Math.min(Math.max(ms, t.salidaMs), t.llegadaMs);
  return posicionEnElipse(t, (t.inversa ? t.llegadaMs - clamp : clamp - t.salidaMs) / 1000);
}

/** La nave como ubicación en tránsito (para calcular Δt con ella). */
export function ubicacionEnTrayectoria(t: Trayectoria, ms: number): Ubicacion {
  return { tipo: 'transito', posicionKm: posicionEnTrayectoria(t, ms) };
}

function velocidadLuna(ms: number): Vec3 {
  const dt = 60_000;
  return por(resta(posicionCuerpoKm('luna', ms + dt), posicionCuerpoKm('luna', ms - dt)), 1 / (2 * (dt / 1000)));
}

/** Planifica el viaje: elige la elipse que llega a la Luna donde va a estar `duracionMs` después de salir. */
export function planificarViajeALaLuna(pedido: PedidoViaje): Trayectoria {
  const duracionMs = pedido.duracionMs ?? DURACION_VIAJE_POR_DEFECTO_MS;
  const r0 = RADIO_TIERRA_KM + (pedido.altitudLeoKm ?? ALTITUD_LEO_POR_DEFECTO_KM);
  const altLuna = pedido.altitudOrbitaLunarKm ?? ALTITUD_ORBITA_LUNAR_POR_DEFECTO_KM;
  const nPuntos = pedido.cantidadDePuntos ?? 60;
  if (!Number.isFinite(pedido.salidaMs)) throw new RangeError('La salida debe ser un instante finito');
  const llegadaMs = pedido.salidaMs + duracionMs;

  const luna = posicionCuerpoKm('luna', llegadaMs);
  const rM = norma(luna);
  const objetivoS = duracionMs / 1000;

  // Tiempo de vuelo en función del semieje: baja cuando el semieje sube (órbita más energética).
  const tof = (a: number) => {
    const e = 1 - r0 / a;
    return tiempoDesdePerigeo(a, e, anomaliaEnRadio(a, e, rM));
  };
  let lo = (r0 + rM) / 2 + 1; // apogeo justo en la Luna: el vuelo más lento
  let hi = 5_000_000;
  if (objetivoS > tof(lo) || objetivoS < tof(hi)) {
    throw new RangeError(
      `Un viaje de ${(duracionMs / 86_400_000).toFixed(2)} días no es posible desde esa órbita: entre ${(tof(hi) / 86_400).toFixed(2)} y ${(tof(lo) / 86_400).toFixed(2)} días`,
    );
  }
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tof(mid) > objetivoS) lo = mid;
    else hi = mid;
  }
  const a = (lo + hi) / 2;
  const e = 1 - r0 / a;
  const nu = anomaliaEnRadio(a, e, rM);

  // Plano de la órbita lunar; el perigeo queda `nu` antes del punto de llegada.
  const vLuna = velocidadLuna(llegadaMs);
  const normal = unit(cruz(luna, vLuna));
  const mHat = unit(luna);
  const tangente = cruz(normal, mHat);
  const ejeP = unit(resta(por(mHat, Math.cos(nu)), por(tangente, Math.sin(nu))));
  const ejeQ = cruz(normal, ejeP);

  // Δv de la TLI: del círculo de salida al perigeo de la elipse.
  const vCirc0 = Math.sqrt(MU_TIERRA / r0);
  const vPerigeo = Math.sqrt(MU_TIERRA * (2 / r0 - 1 / a));
  const deltaVTli = vPerigeo - vCirc0;

  // Velocidad de la nave al llegar (radial + tangencial) y captura (LOI) en órbita circular baja.
  const p = a * (1 - e * e);
  const h = Math.sqrt(MU_TIERRA * p);
  const vRad = (MU_TIERRA / h) * e * Math.sin(nu);
  const vTan = h / rM;
  const vNave = suma(por(mHat, vRad), por(tangente, vTan));
  const vInf = norma(resta(vNave, vLuna));
  const rp = RADIO_LUNA_KM + altLuna;
  const deltaVLoi = Math.sqrt(vInf * vInf + (2 * MU_LUNA) / rp) - Math.sqrt(MU_LUNA / rp);

  const base = { semiejeKm: a, excentricidad: e, ejeP, ejeQ };
  const puntos: PuntoDeTrayectoria[] = [];
  for (let i = 0; i <= nPuntos; i++) {
    const tMs = pedido.salidaMs + (duracionMs * i) / nPuntos;
    puntos.push({ tMs, posicionKm: posicionEnElipse(base, (tMs - pedido.salidaMs) / 1000) });
  }

  return {
    salidaMs: pedido.salidaMs,
    llegadaMs,
    radioSalidaKm: r0,
    ...base,
    anomaliaLlegadaRad: nu,
    deltaVTliKmS: deltaVTli,
    deltaVLoiKmS: deltaVLoi,
    puntos,
  };
}

/**
 * (propuesta) Planifica el viaje de vuelta: sale de la Luna en `salidaMs` y llega a la órbita baja de la Tierra
 * `duracionMs` después. Es el viaje de ida que termina en la Luna justo en `salidaMs`, recorrido al revés.
 */
export function planificarViajeALaTierra(pedido: PedidoViaje): Trayectoria {
  const duracionMs = pedido.duracionMs ?? DURACION_VIAJE_POR_DEFECTO_MS;
  const ida = planificarViajeALaLuna({ ...pedido, salidaMs: pedido.salidaMs - duracionMs, duracionMs });
  const puntos = ida.puntos.map((p) => ({ tMs: pedido.salidaMs + (ida.llegadaMs - p.tMs), posicionKm: p.posicionKm })).reverse();
  return { ...ida, salidaMs: pedido.salidaMs, llegadaMs: pedido.salidaMs + duracionMs, puntos, inversa: true };
}
