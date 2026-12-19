/**
 * Mensajes con demora de señal. El jugador está en la Tierra (Buenos Aires: PROPUESTA) y
 * cada persona en su lugar; la luz tarda `Δt = distancia / c`. Al enviar, el motor decide
 * todo junto: cuándo llega (RX), cuándo vuelve la confirmación (ACK) y, con una plantilla
 * sin IA (la IA llega en la etapa 4), qué contesta la persona y cuándo le llega la
 * respuesta al jugador. El texto de la respuesta queda oculto hasta ese instante.
 */
import { enteroEntre } from '@light-delay/comun';
import { demoraSenialSegundos, type Ubicacion } from './espacio.js';
import type { Nucleo, Persona } from './nucleo.js';
import type { Rasgos } from '@light-delay/personas';

export const UBICACION_DEL_JUGADOR: Ubicacion = { tipo: 'tierra', latitudGrados: -34.6, longitudGrados: -58.4 };

/** Tiempo que tarda la persona en contestar, además de la luz, en segundos (rango de base). */
export const RESPUESTA_MIN_S = 20;
export const RESPUESTA_MAX_S = 120;

export const idDeCanal = (personaId: string): string => `c-${personaId}`;
export type TipoDeCanalDeNave = 'puente' | 'telemetria' | 'alertas';
export const idDeCanalDeNave = (activoId: string, tipo: TipoDeCanalDeNave): string => `n-${activoId}-${tipo}`;
export const personaDeCanal = (canalId: string): string | null => (canalId.startsWith('c-') ? canalId.slice(2) : null);

export interface PlanDeMensaje {
  /** Δt de ida, en ms. */
  readonly demoraMs: number;
  readonly txMs: number;
  /** Llega a la persona. */
  readonly rxMs: number;
  /** El jugador se entera de que llegó. */
  readonly ackMs: number;
  readonly respuesta: { readonly texto: string; readonly envioMs: number; readonly llegadaMs: number };
}

const FRASES = {
  calida: ['Gracias por avisar, lo tengo presente. Cualquier cosa te escribo.', 'Recibido. Me ocupo y te cuento cómo va.'],
  directa: ['Recibido.', 'Entendido. Lo vemos.'],
  prudente: ['Recibido. Antes de moverme quiero revisar bien los números.', 'Entendido. Lo reviso con cuidado y te confirmo.'],
  ambiciosa: ['Recibido. Si hay una oportunidad acá, quiero saberlo.', 'Entendido. ¿Hay algo más grande detrás de esto?'],
} as const;

type Tono = keyof typeof FRASES;

function tonoDe(r: Rasgos): Tono {
  const mayor = Math.max(r.empatia, r.cautela, r.ambicion);
  if (mayor < 0.5) return 'directa';
  if (r.empatia === mayor) return 'calida';
  if (r.cautela === mayor) return 'prudente';
  return 'ambiciosa';
}

/** Respuesta de plantilla según los rasgos de la persona y cuánto tarda en contestar. */
export function responderPorPlantilla(persona: Persona, azar: Nucleo['azar']): { texto: string; segundos: number; azar: Nucleo['azar'] } {
  const frases = FRASES[tonoDe(persona.rasgos)];
  const f = enteroEntre(azar, 0, frases.length - 1);
  const t = enteroEntre(f.azar, RESPUESTA_MIN_S, RESPUESTA_MAX_S);
  const impuntual = persona.defectos.includes('impuntual') ? 2 : 1;
  return { texto: frases[f.valor]!, segundos: t.valor * impuntual, azar: t.azar };
}

/** Planifica el envío de un mensaje a una persona en el instante `ahoraMs`. Pura. */
export function planificarMensaje(nucleo: Nucleo, personaId: string, ahoraMs: number): { plan: PlanDeMensaje; azar: Nucleo['azar'] } {
  const persona = nucleo.mundo.personas[personaId];
  if (!persona) throw new RangeError(`No existe la persona ${personaId}`);
  const demoraMs = Math.round(demoraSenialSegundos(UBICACION_DEL_JUGADOR, persona.ubicacion, ahoraMs) * 1000);
  const rxMs = ahoraMs + demoraMs;
  const r = responderPorPlantilla(persona, nucleo.azar);
  const envioMs = rxMs + r.segundos * 1000;
  return {
    plan: {
      demoraMs,
      txMs: ahoraMs,
      rxMs,
      ackMs: rxMs + demoraMs,
      respuesta: { texto: r.texto, envioMs, llegadaMs: envioMs + demoraMs },
    },
    azar: r.azar,
  };
}
