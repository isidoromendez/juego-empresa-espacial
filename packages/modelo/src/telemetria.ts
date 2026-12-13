/**
 * Telemetría sintética de una nave (docs/arquitectura-backend.md, "Telemetría sintética").
 * No se escribe nada por segundo: es una función determinística de la trayectoria, el
 * instante y la matrícula. La PWA y el servidor calculan lo mismo. Los valores son un
 * modelo simple, no física de verdad (decisión de diseño pendiente de confirmar).
 */
export type LugarDeNave = 'tierra' | 'orbita-terrestre' | 'luna' | 'orbita-lunar' | 'transito';

export interface PuntoDeTrayectoria {
  readonly tMs: number;
  readonly posicionKm: readonly [number, number, number];
}

export interface TrayectoriaDeNave {
  readonly salidaMs: number;
  readonly llegadaMs: number;
  readonly puntos: readonly PuntoDeTrayectoria[];
}

export interface Telemetria {
  /** Distancia al centro de la Tierra, en km. */
  readonly distanciaTierraKm: number;
  /** Velocidad respecto de la Tierra, en km/s. */
  readonly velocidadKmS: number;
  /** Δt hasta la Tierra: lo que tarda la señal, en ms. */
  readonly demoraMs: number;
  readonly combustiblePct: number;
  readonly temperaturaCasco: number;
  readonly temperaturaMotor: number;
}

export const VELOCIDAD_LUZ_KM_S = 299_792.458;
const RADIO_TIERRA_KM = 6371;
const DISTANCIA_LUNA_KM = 384_400;

const norma = (v: readonly [number, number, number]) => Math.hypot(v[0], v[1], v[2]);

/** Número estable en [0, 1) a partir de un texto y un entero (para el "ruido" de los sensores). */
export function ruidoEstable(texto: string, n: number): number {
  let h = 2166136261 ^ n;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

function enTrayectoria(t: TrayectoriaDeNave, ahoraMs: number): { distancia: number; velocidad: number; progreso: number } {
  const p = t.puntos;
  const progreso = Math.min(1, Math.max(0, (ahoraMs - t.salidaMs) / Math.max(1, t.llegadaMs - t.salidaMs)));
  if (p.length < 2) return { distancia: DISTANCIA_LUNA_KM * progreso, velocidad: 1, progreso };
  const ms = Math.min(p[p.length - 1]!.tMs, Math.max(p[0]!.tMs, ahoraMs));
  let i = 0;
  while (i < p.length - 2 && p[i + 1]!.tMs <= ms) i++;
  const a = p[i]!;
  const b = p[i + 1]!;
  const f = b.tMs === a.tMs ? 0 : (ms - a.tMs) / (b.tMs - a.tMs);
  const pos: [number, number, number] = [
    a.posicionKm[0] + (b.posicionKm[0] - a.posicionKm[0]) * f,
    a.posicionKm[1] + (b.posicionKm[1] - a.posicionKm[1]) * f,
    a.posicionKm[2] + (b.posicionKm[2] - a.posicionKm[2]) * f,
  ];
  const dt = (b.tMs - a.tMs) / 1000;
  const dist = Math.hypot(b.posicionKm[0] - a.posicionKm[0], b.posicionKm[1] - a.posicionKm[1], b.posicionKm[2] - a.posicionKm[2]);
  return { distancia: norma(pos), velocidad: dt > 0 ? dist / dt : 0, progreso };
}

/** Telemetría de una nave en `ahoraMs`. Determinística: mismos datos, mismos valores. */
export function telemetriaDe(
  matricula: string,
  lugar: LugarDeNave,
  trayectoria: TrayectoriaDeNave | null,
  ahoraMs: number,
): Telemetria {
  let distancia: number;
  let velocidad: number;
  let consumo: number;
  switch (lugar) {
    case 'tierra':
      distancia = RADIO_TIERRA_KM;
      velocidad = 0;
      consumo = 0;
      break;
    case 'orbita-terrestre':
      distancia = RADIO_TIERRA_KM + 300;
      velocidad = 7.73;
      consumo = 0.05;
      break;
    case 'luna':
      distancia = DISTANCIA_LUNA_KM;
      velocidad = 0;
      consumo = 0.7;
      break;
    case 'orbita-lunar':
      distancia = DISTANCIA_LUNA_KM;
      velocidad = 1.63;
      consumo = 0.6;
      break;
    case 'transito': {
      const t = trayectoria ? enTrayectoria(trayectoria, ahoraMs) : { distancia: DISTANCIA_LUNA_KM / 2, velocidad: 1, progreso: 0.5 };
      distancia = t.distancia;
      velocidad = t.velocidad;
      consumo = 0.05 + 0.55 * t.progreso;
      break;
    }
  }
  const minuto = Math.floor(ahoraMs / 60_000);
  const ruido = (clave: string) => ruidoEstable(`${matricula}:${clave}`, minuto) - 0.5;
  const enMovimiento = velocidad > 0 || lugar === 'luna';
  return {
    distanciaTierraKm: distancia,
    velocidadKmS: velocidad,
    demoraMs: Math.round((distancia / VELOCIDAD_LUZ_KM_S) * 1000),
    combustiblePct: Math.round((100 - 100 * consumo) * 10) / 10,
    temperaturaCasco: Math.round((enMovimiento ? 40 : 15) + ruido('casco') * 6),
    temperaturaMotor: Math.round((velocidad > 0 ? 180 : 25) + ruido('motor') * 10),
  };
}
