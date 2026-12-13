/**
 * Mapa esquemático Tierra–Luna (docs/ui.md). No está a escala: sirve para ver dónde está
 * cada nave y si va de camino. Las coordenadas son las del dibujo (viewBox 0 0 320 140).
 */
export const MAPA = {
  ancho: 320,
  alto: 140,
  tierra: { x: 50, y: 70, r: 16 },
  luna: { x: 270, y: 70, r: 7 },
  /** Radio de los anillos de órbita, dibujados alrededor de cada cuerpo. */
  orbitaTierra: 26,
  orbitaLuna: 15,
} as const;

export type Lugar = 'tierra' | 'orbita-terrestre' | 'luna' | 'orbita-lunar' | 'transito';

export interface TrayectoriaVista {
  readonly salidaMs: number;
  readonly llegadaMs: number;
}

export interface Punto {
  readonly x: number;
  readonly y: number;
}

/** Avance del viaje, de 0 a 1. Sin trayectoria conocida, la mitad. */
export function progresoDelViaje(t: TrayectoriaVista | null, ahoraMs: number): number {
  if (!t || t.llegadaMs <= t.salidaMs) return 0.5;
  return Math.min(1, Math.max(0, (ahoraMs - t.salidaMs) / (t.llegadaMs - t.salidaMs)));
}

/** Posición en el dibujo: en tránsito, sobre un arco entre las órbitas de la Tierra y la Luna. */
export function posicionEnMapa(lugar: Lugar, trayectoria: TrayectoriaVista | null, ahoraMs: number): Punto {
  const { tierra, luna } = MAPA;
  switch (lugar) {
    case 'tierra':
      return { x: tierra.x, y: tierra.y - tierra.r };
    case 'orbita-terrestre':
      return { x: tierra.x + MAPA.orbitaTierra, y: tierra.y };
    case 'luna':
      return { x: luna.x, y: luna.y - luna.r };
    case 'orbita-lunar':
      return { x: luna.x - MAPA.orbitaLuna, y: luna.y };
    case 'transito': {
      const p = progresoDelViaje(trayectoria, ahoraMs);
      const x0 = tierra.x + MAPA.orbitaTierra;
      const x1 = luna.x - MAPA.orbitaLuna;
      return { x: x0 + (x1 - x0) * p, y: tierra.y - 40 * Math.sin(Math.PI * p) };
    }
  }
}

/** Texto corto del lugar, para la lista. */
export const NOMBRE_DE_LUGAR: Readonly<Record<Lugar, string>> = {
  tierra: 'En la Tierra',
  'orbita-terrestre': 'En órbita terrestre',
  luna: 'En la Luna',
  'orbita-lunar': 'En órbita lunar',
  transito: 'En viaje',
};

/** Meses que alcanza la caja con el gasto actual; `null` si no hay gasto. */
export function mesesDeCajaVista(caja: number, gastoMensual: number): number | null {
  if (gastoMensual <= 0) return null;
  return Math.max(0, caja) / gastoMensual;
}

export function textoMeses(meses: number | null): string {
  if (meses === null) return 'sin gastos';
  if (meses < 1) return 'menos de un mes';
  return `${meses.toFixed(1).replace('.', ',')} meses`;
}

export const textoCreditos = (n: number): string => `${n.toLocaleString('es-AR')} cr`;
