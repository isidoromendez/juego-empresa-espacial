/**
 * Cuando un miembro dijo que iba a hacer algo (pedir un préstamo, cargar combustible…) y el juego no lo pudo hacer, el miembro
 * no se entera por la respuesta que ya escribió: se lo despierta enseguida con el motivo para que le cuente al dueño lo que pasó de verdad.
 */
import { agendarDespertadorPropio, type Nucleo, type ResultadoDeDecision } from '@light-delay/motor';

/** Cuánto tarda en despertarse para enterarse (el miembro lo "mira" casi enseguida). */
export const ESPERA_PARA_ENTERARSE_MS = 30_000;

export function conAvisoDeLoQueNoSePudo(nucleo: Nucleo, personaId: string, hecha: ResultadoDeDecision | undefined | null, ahoraMs: number): Nucleo {
  if (!hecha) return nucleo;
  const persona = nucleo.mundo.personas[personaId];
  if (!persona?.empresaId) return nucleo;
  // Lo que pasó de verdad le llega al miembro como tarea de su próximo despertar (el mismo patrón del despertador propio): ahí cuenta cómo salió.
  const salida = hecha.salidas[0];
  const que = salida ? String((salida.datos as Record<string, unknown> | undefined)?.['que'] ?? '') : undefined;
  const nota = hecha.aplicada
    ? `Lo que dijiste que ibas a hacer${que ? ` (${que})` : ''} ya se hizo o está en marcha. Mirá la situación actual (caja, deudas, naves) y contale al jefe cómo salió de verdad, solo eso (sin repetir el parte de la base), con tu forma de ser. Si te pidió otras cosas que quedaron sin hacer, seguí ahora con la siguiente (una acción).`.slice(0, 400)
    : hecha.motivo
      ? `No se pudo hacer lo que dijiste que ibas a hacer. Contale al jefe qué pasó, solo eso, sin decirle que está hecho. Motivo: ${hecha.motivo}`.slice(0, 300)
      : undefined;
  if (!nota) return nucleo;
  return agendarDespertadorPropio(nucleo, personaId, persona.empresaId, ahoraMs + ESPERA_PARA_ENTERARSE_MS, ahoraMs, ahoraMs, nota).nucleo;
}
