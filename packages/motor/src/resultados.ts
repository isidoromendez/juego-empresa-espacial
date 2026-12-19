/**
 * Anotar lo que le pasó a un miembro y cómo lo vive (paso 6; **propuesta**). Al anotar un hecho claro, la
 * confianza del miembro con su empresa se mueve de forma determinística y **ponderada por sus rasgos**: el
 * cauteloso sube poco con un acierto y baja mucho con un error; el ambicioso, al revés. Los dudosos se anotan
 * pero no mueven nada. La subida por historial tiene tope, para que una buena racha no lleve la confianza (y con
 * ella la autonomía) al máximo. Funciones puras.
 */
import { type ClaseDeHecho, type Hecho, anotarHecho, conHistorial, historialDe } from '@light-delay/personas';
import type { DatosMundo, Persona } from './nucleo.js';
import { RELACION_INICIAL, ajustarRelacion } from '@light-delay/personas';

/** (propuesta) Cuánto se mueve la confianza con un hecho de peso normal, hasta la mitad del máximo por paso. */
export const PASO_DE_CONFIANZA = 0.02;
/** (propuesta) Hasta dónde puede subir la confianza por acierto; más arriba solo la mueve el trato del dueño. */
export const TOPE_DE_CONFIANZA_POR_HISTORIAL = 0.6;

/** De 0,5 a 1,5: cuánto le pesa a esta persona un hecho de esta clase. */
export function pesoDelHecho(p: Persona, clase: ClaseDeHecho): number {
  const r = p.rasgos;
  if (clase === 'acierto') return 0.5 + 0.5 * r.ambicion + 0.5 * (1 - r.cautela);
  if (clase === 'error') return 0.5 + 0.5 * r.cautela + 0.5 * (1 - r.ambicion);
  return 0;
}

/** Anota el hecho en el historial de la persona y, si es claro, mueve su confianza. Si la persona no existe, no hace nada. */
export function registrarHecho(mundo: DatosMundo, personaId: string, hecho: Hecho): DatosMundo {
  const persona = mundo.personas[personaId];
  if (!persona) return mundo;
  const conHecho = conHistorial(mundo, anotarHecho(historialDe(mundo, personaId), hecho));
  const empresaId = persona.empresaId;
  if (!empresaId || hecho.clase === 'dudoso') return conHecho;
  const actual = persona.relaciones[empresaId] ?? RELACION_INICIAL;
  const peso = pesoDelHecho(persona, hecho.clase);
  const delta = hecho.clase === 'acierto' ? Math.max(0, Math.min(PASO_DE_CONFIANZA * peso, TOPE_DE_CONFIANZA_POR_HISTORIAL - actual.confianza)) : -2 * PASO_DE_CONFIANZA * peso;
  if (delta === 0) return conHecho;
  const relacion = ajustarRelacion(actual, { confianza: delta });
  return { ...conHecho, personas: { ...conHecho.personas, [personaId]: { ...persona, relaciones: { ...persona.relaciones, [empresaId]: relacion } } } };
}
