/**
 * Cuando un miembro dijo que iba a hacer algo (pedir un préstamo, cargar combustible…) y el juego no lo pudo hacer, el miembro
 * no se entera por la respuesta que ya escribió: se lo despierta enseguida con el motivo para que le cuente al dueño lo que pasó de verdad.
 */
import { agendarDespertadorPropio, type Nucleo, type ResultadoDeDecision } from '@light-delay/motor';

/** Cuánto tarda en despertarse para enterarse (el miembro lo "mira" casi enseguida). */
export const ESPERA_PARA_ENTERARSE_MS = 30_000;

export function conAvisoDeLoQueNoSePudo(nucleo: Nucleo, personaId: string, hecha: ResultadoDeDecision | undefined | null, ahoraMs: number, pedidoDelJefe?: string): Nucleo {
  if (!hecha) return nucleo;
  const persona = nucleo.mundo.personas[personaId];
  if (!persona?.empresaId) return nucleo;
  // Lo que pasó de verdad le llega al miembro como tarea de su próximo despertar (el mismo patrón del despertador propio): ahí cuenta cómo salió.
  const salida = hecha.salidas[0];
  const que = salida ? String((salida.datos as Record<string, unknown> | undefined)?.['que'] ?? '') : undefined;
  // El miembro no se acuerda de lo que el jefe le pidió salvo que se lo contemos: sin esto cumple el primer paso y se olvida de los demás.
  const pidio = (n: number): string => (pedidoDelJefe?.trim() ? ` El jefe pidió: "${pedidoDelJefe.trim().slice(0, n)}".` : '');
  const monto = Number((salida?.datos as Record<string, unknown> | undefined)?.['monto']);
  const nota = hecha.aplicada
    ? `Dato del juego, no lo cites: se aplicó${que ? ` ${que.slice(0, 40)}` : ''}${Number.isFinite(monto) && monto > 0 ? ` (${Math.round(monto)} créditos)` : ''} y no hay que repetirlo.${pidio(110)} Si el jefe pidió algo más que todavía no hiciste, hacelo ahora (una acción). Contale cómo salió con tus palabras.`.slice(0, 300)
    : hecha.motivo
      ? `No se pudo hacer lo que dijiste. Motivo: ${hecha.motivo.slice(0, 110)}.${pidio(90)} Contale al jefe qué pasó, sin decir que está hecho.`.slice(0, 300)
      : undefined;
  if (!nota) return nucleo;
  return agendarDespertadorPropio(nucleo, personaId, persona.empresaId, ahoraMs + ESPERA_PARA_ENTERARSE_MS, ahoraMs, ahoraMs, nota).nucleo;
}
