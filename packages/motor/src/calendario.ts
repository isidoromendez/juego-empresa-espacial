/**
 * El calendario del entorno es uno solo: una sola agenda con eventos de distintos dueños (docs/arquitectura-miembros-y-modelos.md,
 * sección 6). El dueño de cada evento se deduce de lo que es el evento, así no hay que migrar nada: de empresa (pagos, pedidos),
 * de un activo (llegadas, decisiones de nave) o de un miembro (su despertador). El jugador ve lo de su empresa y de sus activos,
 * y nunca los despertadores de los miembros. Los despertadores propios de un miembro tienen topes que pone el calendario,
 * no el miembro. Funciones puras.
 */
import { DIA_MS, MAX_ADELANTO_DE_DESPERTADOR_DIAS, MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO, MAX_TAREAS_SUMADAS_POR_DESPERTADOR, MIN_SEPARACION_DE_DESPERTADORES_MS } from '@light-delay/contrato';
import { type EventoAgendado, agendar } from './agenda.js';
import type { Nucleo, TareaSumada } from './nucleo.js';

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
export const compromisosDe = (nucleo: Nucleo, personaId: string, ahoraMs: number): readonly { readonly en: number; readonly nota: string; readonly pedidaMs?: number }[] =>
  despertadoresDe(nucleo, personaId)
    .flatMap((e) => {
      if (e.en <= ahoraMs) return [];
      const d = (e.datos ?? {}) as { nota?: string; tambien?: readonly TareaSumada[] };
      return [...(d.nota ? [{ en: e.en, nota: d.nota }] : []), ...(d.tambien ?? []).map((t) => ({ en: e.en, nota: t.nota, pedidaMs: t.pedidaMs }))];
    })
    .sort((a, b) => a.en - b.en);

export interface ResultadoDeDespertador {
  readonly nucleo: Nucleo;
  readonly agendado: boolean;
  readonly motivo?: string;
  /** Si no había lugar para otro despertador (o había uno muy cerca), a qué despertador existente se le sumó la tarea. */
  readonly sumadoAMs?: number;
}

/**
 * El miembro pide que lo despierten en `enMs`. El calendario lo acepta solo si es a futuro y dentro del adelanto máximo. Si no hay
 * lugar para otro despertador (tope de pendientes) o ya tiene uno muy cerca, no rechaza: suma la tarea al despertador suyo más
 * cercano en el tiempo, anterior o posterior (Isidoro, 25/12/2026), y ese despertador le trae todas sus tareas, cada una con la hora
 * que había pedido. Es una regla del calendario, no del miembro: el miembro decide qué hace con cada tarea cuando lo despiertan.
 */
export function agendarDespertadorPropio(nucleo: Nucleo, personaId: string, empresaId: string, enMs: number, ahoraMs: number, desdeMs: number = ahoraMs, nota?: string): ResultadoDeDespertador {
  const rechazo = (motivo: string): ResultadoDeDespertador => ({ nucleo, agendado: false, motivo });
  if (!nucleo.mundo.personas[personaId]) return rechazo('Esa persona no existe.');
  if (!Number.isFinite(enMs) || enMs <= ahoraMs) return rechazo('El despertador tiene que ser a futuro.');
  if (enMs > ahoraMs + MAX_ADELANTO_DE_DESPERTADOR_DIAS * DIA_MS) return rechazo('El despertador está demasiado lejos.');
  const propios = despertadoresDe(nucleo, personaId);
  if (propios.length >= MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO || propios.some((e) => Math.abs(e.en - enMs) < MIN_SEPARACION_DE_DESPERTADORES_MS)) {
    const masCercano = propios.reduce((m, e) => (Math.abs(e.en - enMs) < Math.abs(m.en - enMs) ? e : m));
    return sumarAlDespertador(nucleo, masCercano, enMs, nota);
  }
  return { nucleo: agendar(nucleo, [{ en: enMs, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId, personaId, desdeMs, ...(nota ? { nota: nota.slice(0, 300) } : {}) } }]), agendado: true };
}

/** Suma la tarea al despertador `destino`: sin nota no hay nada que sumar (ya lo van a despertar), y hay un tope de tareas por despertador. */
function sumarAlDespertador(nucleo: Nucleo, destino: EventoAgendado, pedidaMs: number, nota?: string): ResultadoDeDespertador {
  const texto = nota?.trim().slice(0, 300);
  if (!texto) return { nucleo, agendado: true, sumadoAMs: destino.en };
  const d = (destino.datos ?? {}) as { tambien?: readonly TareaSumada[] };
  const tambien = d.tambien ?? [];
  if (tambien.length >= MAX_TAREAS_SUMADAS_POR_DESPERTADOR) return { nucleo, agendado: false, motivo: 'Ese despertador ya tiene todas las tareas que admite.' };
  const datos = { ...(destino.datos as object), tambien: [...tambien, { pedidaMs, nota: texto }] };
  return { nucleo: { ...nucleo, agenda: nucleo.agenda.map((e) => (e === destino ? { ...e, datos } : e)) }, agendado: true, sumadoAMs: destino.en };
}
