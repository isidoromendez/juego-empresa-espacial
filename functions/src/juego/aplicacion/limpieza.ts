import { GUARDAR_SALIDA_DIAS, GUARDAR_ANEXOS_DIAS, GUARDAR_COMANDOS_DIAS, GUARDAR_EVENTOS_DIAS, GUARDAR_ACTIVIDAD_DIAS } from '@light-delay/contrato';
export { GUARDAR_SALIDA_DIAS, GUARDAR_ANEXOS_DIAS, GUARDAR_COMANDOS_DIAS, GUARDAR_EVENTOS_DIAS, GUARDAR_ACTIVIDAD_DIAS };
import type { Limpieza, ResumenDeLimpieza } from '../puertos/limpieza.js';

const DIA_MS = 86_400_000;



/** La limpieza diaria de lo viejo: calcula los cortes y se los pasa al adaptador. */
export function limpiezaDiaria(limpieza: Limpieza, ahoraMs: number): Promise<ResumenDeLimpieza> {
  return limpieza.limpiar({ salidaMs: ahoraMs - GUARDAR_SALIDA_DIAS * DIA_MS, anexosMs: ahoraMs - GUARDAR_ANEXOS_DIAS * DIA_MS, comandosMs: ahoraMs - GUARDAR_COMANDOS_DIAS * DIA_MS, eventosMs: ahoraMs - GUARDAR_EVENTOS_DIAS * DIA_MS, actividadMs: ahoraMs - GUARDAR_ACTIVIDAD_DIAS * DIA_MS });
}
