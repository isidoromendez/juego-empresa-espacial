/**
 * Anotar lo que le pasó a un miembro (paso 6). El motor solo lleva el historial de hechos: no mueve la confianza con
 * cuentas ni la pondera por rasgos. Cómo vive cada miembro lo que le pasó (y si su confianza con el dueño cambia) lo
 * decide él al leer su historial (`lectura.ts`), y el motor valida el ajuste. Funciones puras.
 */
import { type Hecho, anotarHecho, conHistorial, historialDe } from '@light-delay/personas';
import type { DatosMundo } from './nucleo.js';

/** Anota el hecho en el historial de la persona. Si la persona no existe, no hace nada. */
export function registrarHecho(mundo: DatosMundo, personaId: string, hecho: Hecho): DatosMundo {
  if (!mundo.personas[personaId]) return mundo;
  return conHistorial(mundo, anotarHecho(historialDe(mundo, personaId), hecho));
}
