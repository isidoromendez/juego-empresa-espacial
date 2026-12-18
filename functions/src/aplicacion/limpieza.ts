import type { Limpieza, ResumenDeLimpieza } from '../puertos/limpieza.js';

const DIA_MS = 86_400_000;

/** (propuesta) Los ítems ya despachados de la bandeja de salida se guardan 30 días. */
export const GUARDAR_SALIDA_DIAS = 30;
/** (propuesta) Los anexos (historia de movimientos y usos de la IA) se guardan 90 días. */
export const GUARDAR_ANEXOS_DIAS = 90;

/** Los registros de comandos (idempotencia) se guardan 30 días: un reintento legítimo ocurre en segundos o minutos. */
export const GUARDAR_COMANDOS_DIAS = 30;

/** La limpieza diaria de lo viejo: calcula los cortes y se los pasa al adaptador. */
export function limpiezaDiaria(limpieza: Limpieza, ahoraMs: number): Promise<ResumenDeLimpieza> {
  return limpieza.limpiar({ salidaMs: ahoraMs - GUARDAR_SALIDA_DIAS * DIA_MS, anexosMs: ahoraMs - GUARDAR_ANEXOS_DIAS * DIA_MS, comandosMs: ahoraMs - GUARDAR_COMANDOS_DIAS * DIA_MS });
}
