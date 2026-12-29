/** Lugares del mundo y cuentas simples de la caja. */
export type Lugar = 'tierra' | 'orbita-terrestre' | 'luna' | 'orbita-lunar' | 'transito';

export interface TrayectoriaVista {
  readonly salidaMs: number;
  readonly llegadaMs: number;
}

/** Avance del viaje, de 0 a 1. Sin trayectoria conocida, la mitad. */
export function progresoDelViaje(t: TrayectoriaVista | null, ahoraMs: number): number {
  if (!t || t.llegadaMs <= t.salidaMs) return 0.5;
  return Math.min(1, Math.max(0, (ahoraMs - t.salidaMs) / (t.llegadaMs - t.salidaMs)));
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
