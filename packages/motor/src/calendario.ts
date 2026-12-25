/**
 * El calendario del entorno es uno solo: una sola agenda con eventos de distintos dueños (docs/arquitectura-miembros-y-modelos.md,
 * sección 6). El dueño de cada evento se deduce de lo que es el evento, así no hay que migrar nada: de empresa (pagos, pedidos),
 * de un activo (llegadas, decisiones de nave) o de un miembro (su despertador). El jugador ve lo de su empresa y de sus activos,
 * y nunca los despertadores de los miembros. Los despertadores propios de un miembro tienen topes que pone el calendario,
 * no el miembro. Funciones puras.
 */
import { DIA_MS, MAX_ADELANTO_DE_DESPERTADOR_DIAS, MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO, MIN_SEPARACION_DE_DESPERTADORES_MS } from '@light-delay/contrato';
import { type EventoAgendado, agendar } from './agenda.js';
import type { Nucleo } from './nucleo.js';

/** El despertador de un miembro (su parte y las veces que se pide volver). */
export const PARTE_DEL_MIEMBRO = 'parte-del-miembro';

export type DuenoDeEvento = { readonly tipo: 'empresa' | 'activo' | 'miembro'; readonly id: string } | { readonly tipo: 'entorno' };

export function duenoDelEvento(nucleo: Nucleo, e: Pick<EventoAgendado, 'tipo' | 'datos'>): DuenoDeEvento {
  const d = (e.datos ?? {}) as { empresaId?: string; activoId?: string; personaId?: string; pedidoId?: string; decisionId?: string };
  if (e.tipo === PARTE_DEL_MIEMBRO && d.personaId) return { tipo: 'miembro', id: d.personaId };
  if (d.activoId) return { tipo: 'activo', id: d.activoId };
  if (d.empresaId) return { tipo: 'empresa', id: d.empresaId };
  const pedido = d.pedidoId ? nucleo.mundo.pedidos?.[d.pedidoId] : undefined;
  if (pedido) return { tipo: 'empresa', id: pedido.empresaId };
  const decision = d.decisionId ? nucleo.mundo.decisiones?.[d.decisionId] : undefined;
  if (decision) return { tipo: 'empresa', id: decision.empresaId };
  return { tipo: 'entorno' };
}

export interface EventoVisible {
  readonly en: number;
  readonly tipo: string;
  readonly dueno: DuenoDeEvento;
}

/** Lo que el jugador de una empresa puede ver del calendario: lo de su empresa y de sus activos. Nunca despertadores de miembros ni eventos del entorno. */
export function calendarioVisible(nucleo: Nucleo, empresaId: string): readonly EventoVisible[] {
  return nucleo.agenda
    .map((e) => ({ en: e.en, tipo: e.tipo, dueno: duenoDelEvento(nucleo, e) }))
    .filter((e) => (e.dueno.tipo === 'empresa' && e.dueno.id === empresaId) || (e.dueno.tipo === 'activo' && nucleo.mundo.activos[e.dueno.id]?.empresaId === empresaId))
    .sort((a, b) => a.en - b.en);
}

/** Los despertadores que un miembro tiene pendientes en la agenda. */
export const despertadoresDe = (nucleo: Nucleo, personaId: string): readonly EventoAgendado[] =>
  nucleo.agenda.filter((e) => e.tipo === PARTE_DEL_MIEMBRO && (e.datos as { personaId?: string } | undefined)?.personaId === personaId);

/** Lo que un miembro se anotó para acordarse: sus despertadores a futuro que tienen una nota. */
export const compromisosDe = (nucleo: Nucleo, personaId: string, ahoraMs: number): readonly { readonly en: number; readonly nota: string }[] =>
  despertadoresDe(nucleo, personaId)
    .flatMap((e) => {
      const nota = (e.datos as { nota?: string } | undefined)?.nota;
      return nota && e.en > ahoraMs ? [{ en: e.en, nota }] : [];
    })
    .sort((a, b) => a.en - b.en);

export interface ResultadoDeDespertador {
  readonly nucleo: Nucleo;
  readonly agendado: boolean;
  readonly motivo?: string;
}

/**
 * El miembro pide que lo despierten en `enMs`. El calendario lo acepta solo si es a futuro, dentro del adelanto máximo, con
 * lugar (tope de pendientes) y separado de los otros despertadores suyos. Si no, no se agenda y el calendario dice por qué.
 */
export function agendarDespertadorPropio(nucleo: Nucleo, personaId: string, empresaId: string, enMs: number, ahoraMs: number, desdeMs: number = ahoraMs, nota?: string): ResultadoDeDespertador {
  const rechazo = (motivo: string): ResultadoDeDespertador => ({ nucleo, agendado: false, motivo });
  if (!nucleo.mundo.personas[personaId]) return rechazo('Esa persona no existe.');
  if (!Number.isFinite(enMs) || enMs <= ahoraMs) return rechazo('El despertador tiene que ser a futuro.');
  if (enMs > ahoraMs + MAX_ADELANTO_DE_DESPERTADOR_DIAS * DIA_MS) return rechazo('El despertador está demasiado lejos.');
  const propios = despertadoresDe(nucleo, personaId);
  if (propios.length >= MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO) return rechazo('Ya tiene demasiados despertadores pendientes.');
  if (propios.some((e) => Math.abs(e.en - enMs) < MIN_SEPARACION_DE_DESPERTADORES_MS)) return rechazo('Ya tiene un despertador muy cerca de ese momento.');
  return { nucleo: agendar(nucleo, [{ en: enMs, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId, personaId, desdeMs, ...(nota ? { nota: nota.slice(0, 300) } : {}) } }]), agendado: true };
}
