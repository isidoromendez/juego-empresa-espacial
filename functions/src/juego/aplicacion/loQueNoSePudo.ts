/**
 * Cuando un miembro dijo que iba a hacer algo (pedir un préstamo, cargar combustible…) y el juego no lo pudo hacer, el miembro
 * no se entera por la respuesta que ya escribió: se lo despierta enseguida con el motivo para que le cuente al dueño lo que pasó de verdad.
 */
import { agendarDespertadorPropio, type Nucleo, type ResultadoDeDecision } from '@light-delay/motor';

/** Cuánto tarda en despertarse para enterarse (el miembro lo "mira" casi enseguida). */
export const ESPERA_PARA_ENTERARSE_MS = 30_000;

export function conAvisoDeLoQueNoSePudo(nucleo: Nucleo, personaId: string, hecha: ResultadoDeDecision | undefined | null, ahoraMs: number): Nucleo {
  if (!hecha || hecha.aplicada || !hecha.motivo) return nucleo;
  const persona = nucleo.mundo.personas[personaId];
  if (!persona?.empresaId) return nucleo;
  const nota = `No se pudo hacer lo que dijiste que ibas a hacer: ${hecha.motivo} Contale al jefe qué pasó, sin decirle que está hecho.`.slice(0, 300);
  return agendarDespertadorPropio(nucleo, personaId, persona.empresaId, ahoraMs + ESPERA_PARA_ENTERARSE_MS, ahoraMs, ahoraMs, nota).nucleo;
}
