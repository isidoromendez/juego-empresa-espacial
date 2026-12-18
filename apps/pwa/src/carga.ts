/**
 * Pantalla de carga: una consola que va soltando líneas de a poco mientras la app se prepara.
 * Los textos son del mundo del juego, no de la máquina de abajo, y valen para cualquier rubro (nada de flotas ni cargas).
 * Si la app carga antes, la pantalla simplemente desaparece; si tarda, avisa y ofrece reintentar.
 */
export const LINEAS_DE_CARGA: readonly string[] = [
  'Encendiendo la central de mando',
  'Alineando relojes con la Tierra',
  'Midiendo la demora de la señal',
  'Buscando a tu equipo',
  'Abriendo la bitácora de operaciones',
  'Revisando los libros de la empresa',
  'Poniéndose al día con lo que pasó',
  'Calibrando la antena',
  'Verificando el enlace con cada puesto',
  'Preparando el tablero',
];

/** Antes de esto no se dibuja nada: una carga rápida no muestra un destello de consola. */
export const RETARDO_INICIAL_MS = 250;
/** Tiempo total en que se sueltan todas las líneas (Isidoro: unos 8 segundos); la pausa entre línea y línea sale de repartirlo. */
export const TOTAL_DE_LINEAS_MS = 8000;
/** Cada cuánto aparece la línea siguiente. */
export const CADA_LINEA_MS = TOTAL_DE_LINEAS_MS / LINEAS_DE_CARGA.length;
/** Cuando se acabaron las líneas y sigue sin cargar, se espera la señal; pasado este tiempo, se avisa y se ofrece reintentar. */
export const AVISO_DE_DEMORA_MS = 12_000;

export interface VistaDeCarga {
  /** Cuántas líneas se muestran (las primeras N). La última todavía está "en curso". */
  readonly lineas: number;
  /** Se acabaron las líneas y la app sigue sin cargar. */
  readonly esperando: boolean;
  /** Tarda demasiado: mostrar el aviso con el botón para reintentar. */
  readonly tarda: boolean;
}

/** Qué se ve a los `ms` milisegundos de haber empezado a cargar. */
export function vistaDeCarga(ms: number): VistaDeCarga {
  if (ms < RETARDO_INICIAL_MS) return { lineas: 0, esperando: false, tarda: false };
  const lineas = Math.min(LINEAS_DE_CARGA.length, 1 + Math.floor((ms - RETARDO_INICIAL_MS) / CADA_LINEA_MS));
  const esperando = lineas >= LINEAS_DE_CARGA.length && ms - RETARDO_INICIAL_MS >= LINEAS_DE_CARGA.length * CADA_LINEA_MS;
  return { lineas, esperando, tarda: ms >= AVISO_DE_DEMORA_MS };
}
