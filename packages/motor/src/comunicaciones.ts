/**
 * Mensajes con demora de señal. El jugador está en la Tierra (Buenos Aires: PROPUESTA) y
 * cada persona en su lugar; la luz tarda `Δt = distancia / c`. Al enviar, el motor decide
 * los tiempos: cuándo llega (RX), cuándo vuelve la confirmación (ACK) y, si la persona contesta,
 * cuándo le llega la respuesta al jugador. Qué dice lo escribe la persona (no hay frases armadas por
 * rasgos): si no contesta, el mensaje queda enviado y recibido, sin respuesta. El texto de la
 * respuesta queda oculto hasta ese instante.
 */
import { enteroEntre } from '@light-delay/comun';
import { demoraSenialSegundos, type Ubicacion } from './espacio.js';
import type { Nucleo } from './nucleo.js';

export const UBICACION_DEL_JUGADOR: Ubicacion = { tipo: 'tierra', latitudGrados: -34.6, longitudGrados: -58.4 };

/** Tiempo que tarda la persona en contestar, además de la luz, en segundos (rango de base). */
export const RESPUESTA_MIN_S = 20;
export const RESPUESTA_MAX_S = 120;

export const idDeCanal = (personaId: string): string => `c-${personaId}`;
export type TipoDeCanalDeNave = 'puente' | 'telemetria' | 'alertas';
export const idDeCanalDeNave = (activoId: string, tipo: TipoDeCanalDeNave): string => `n-${activoId}-${tipo}`;
/** El canal de la empresa: están todos los miembros y el dueño. */
export const idDeCanalDeEmpresa = (empresaId: string): string => `ce-${empresaId}`;
export const empresaDeCanal = (canalId: string): string | null => (canalId.startsWith('ce-') ? canalId.slice(3) : null);
export const personaDeCanal = (canalId: string): string | null => (canalId.startsWith('c-') ? canalId.slice(2) : null);

export interface PlanDeMensaje {
  /** Δt de ida, en ms. */
  readonly demoraMs: number;
  readonly txMs: number;
  /** Llega a la persona. */
  readonly rxMs: number;
  /** El jugador se entera de que llegó. */
  readonly ackMs: number;
  /** Cuándo saldría y llegaría la respuesta, si la persona contesta. */
  readonly respuesta: { readonly envioMs: number; readonly llegadaMs: number };
}

/** Cuánto tarda la persona en contestar, además de la luz (segundos). */
function tardanzaDeRespuesta(azar: Nucleo['azar']): { segundos: number; azar: Nucleo['azar'] } {
  const t = enteroEntre(azar, RESPUESTA_MIN_S, RESPUESTA_MAX_S);
  return { segundos: t.valor, azar: t.azar };
}

/** Planifica el envío de un mensaje a una persona en el instante `ahoraMs`. Pura. */
export function planificarMensaje(nucleo: Nucleo, personaId: string, ahoraMs: number, tiempoDeRespuestaS?: number): { plan: PlanDeMensaje; azar: Nucleo['azar'] } {
  const persona = nucleo.mundo.personas[personaId];
  if (!persona) throw new RangeError(`No existe la persona ${personaId}`);
  const demoraMs = Math.round(demoraSenialSegundos(UBICACION_DEL_JUGADOR, persona.ubicacion, ahoraMs) * 1000);
  const rxMs = ahoraMs + demoraMs;
  // Si la persona tiene el hábito de tardar un tiempo en contestar, es ese; si no, se sortea el de base.
  const r = tiempoDeRespuestaS !== undefined ? { segundos: tiempoDeRespuestaS, azar: nucleo.azar } : tardanzaDeRespuesta(nucleo.azar);
  const envioMs = rxMs + r.segundos * 1000;
  return {
    plan: {
      demoraMs,
      txMs: ahoraMs,
      rxMs,
      ackMs: rxMs + demoraMs,
      respuesta: { envioMs, llegadaMs: envioMs + demoraMs },
    },
    azar: r.azar,
  };
}

/** Cuándo llega a `aId` un mensaje que `deId` (o el jefe, con `'jugador'`) manda en `ms`: la luz tarda según dónde está cada uno. Pura. */
export function llegadaEntre(nucleo: Nucleo, deId: string, aId: string, ms: number): number {
  const origen = deId === 'jugador' ? UBICACION_DEL_JUGADOR : nucleo.mundo.personas[deId]?.ubicacion;
  const destino = aId === 'jugador' ? UBICACION_DEL_JUGADOR : nucleo.mundo.personas[aId]?.ubicacion;
  if (!origen || !destino) throw new RangeError(`No existe ${origen ? aId : deId}`);
  return ms + Math.round(demoraSenialSegundos(origen, destino, ms) * 1000);
}

/** Si la persona contesta un mensaje que le llegó en `recibidoMs`: cuándo sale su respuesta y cuándo le llega al jefe. Pura. */
export function planificarContestacion(nucleo: Nucleo, personaId: string, recibidoMs: number, tiempoDeRespuestaS?: number): { envioMs: number; llegadaAlJefeMs: number; demoraAlJefeMs: number; azar: Nucleo['azar'] } {
  const r = tiempoDeRespuestaS !== undefined ? { segundos: tiempoDeRespuestaS, azar: nucleo.azar } : tardanzaDeRespuesta(nucleo.azar);
  const envioMs = recibidoMs + r.segundos * 1000;
  const llegadaAlJefeMs = llegadaEntre(nucleo, personaId, 'jugador', envioMs);
  return { envioMs, llegadaAlJefeMs, demoraAlJefeMs: llegadaAlJefeMs - envioMs, azar: r.azar };
}

const sinTildes = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PALABRAS_SUELTAS = new Set(['jefa', 'jefe', 'de', 'del', 'la', 'el', 'los', 'las']);

/**
 * A quién le toca un mensaje en el canal de la empresa: a quien se nombra (nombre, apellido) o a quien tiene el puesto que se
 * nombra ("gerente", "operaciones", "RRHH", "piloto"). A los demás no se los despierta: leen y no contestan. Hay un tope.
 * Pura, sin IA: es el chequeo barato de antes de despertar a nadie.
 */
export function aQuienLeToca(nucleo: Nucleo, empresaId: string, texto: string, tope: number): readonly string[] {
  const t = ` ${sinTildes(texto).replace(/[^a-z0-9ñ]+/g, ' ')} `;
  const aparece = (palabra: string): boolean => palabra.length >= 4 && !PALABRAS_SUELTAS.has(palabra) && t.includes(` ${palabra} `);
  return Object.values(nucleo.mundo.personas)
    .filter((p) => p.empresaId === empresaId && !p.candidatura)
    .filter((p) => [...sinTildes(p.nombre).split(/\s+/), ...sinTildes(p.puesto).split(/\s+/)].some(aparece))
    .map((p) => p.id)
    .sort()
    .slice(0, tope);
}

/** Un mensaje guardado en el canal de la empresa, con quién lo escribió y cuándo salió. */
export interface MensajeDelEquipo {
  /** `'jugador'` o el id de la persona que lo escribió. */
  readonly deId: string;
  readonly deNombre: string;
  readonly texto: string;
  readonly txMs: number;
}

/**
 * Lo que una persona del canal de la empresa todavía no leyó: los mensajes que ya le llegaron (la luz tarda según dónde está
 * quien lo escribió y dónde está ella) después de la última vez que leyó y hasta `hastaMs`. Si hay más que `tope`, los últimos.
 * Pura. Sus propios mensajes no se cuentan.
 */
export function noLeidosDelCanal(nucleo: Nucleo, personaId: string, mensajes: readonly MensajeDelEquipo[], hastaMs: number, tope: number): readonly MensajeDelEquipo[] {
  const yo = nucleo.mundo.personas[personaId];
  if (!yo) return [];
  const desdeMs = yo.leidoCanalMs ?? -Infinity;
  return mensajes
    .filter((m) => m.deId !== personaId)
    .filter((m) => {
      const origen = m.deId === 'jugador' ? UBICACION_DEL_JUGADOR : nucleo.mundo.personas[m.deId]?.ubicacion;
      if (!origen) return false;
      const llegaMs = m.txMs + Math.round(demoraSenialSegundos(origen, yo.ubicacion, m.txMs) * 1000);
      return llegaMs > desdeMs && llegaMs <= hastaMs;
    })
    .sort((a, b) => a.txMs - b.txMs)
    .slice(-tope);
}

/** Anota hasta cuándo leyó cada persona del canal de la empresa. Pura. */
export function marcarLeidoCanal(nucleo: Nucleo, hastaMs: ReadonlyMap<string, number>): Nucleo {
  const personas = { ...nucleo.mundo.personas };
  for (const [id, ms] of hastaMs) {
    const p = personas[id];
    if (p) personas[id] = { ...p, leidoCanalMs: ms };
  }
  return { ...nucleo, mundo: { ...nucleo.mundo, personas } };
}
