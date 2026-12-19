/**
 * Agenda de eventos y avance del mundo en el tiempo.
 *
 * El estado del motor es un valor: reloj (`avanzadoHasta`), azar con semilla,
 * contador de eventos y la agenda (cola de eventos futuros). `avanzar` procesa
 * en orden todo lo vencido hasta un instante y devuelve un estado nuevo; no
 * lee ningún reloj ni azar global, así que repetirlo da exactamente lo mismo.
 * Los instantes son ms desde 1970 (epoch) del tiempo real; la fecha del juego
 * se obtiene con `tiempo.ts`.
 */
import { type EstadoAzar, nuevoAzar } from '@light-delay/comun';

/** Algo que va a pasar en el futuro, tal como lo pide quien lo agenda. */
export interface NuevoEvento {
  readonly en: number;
  readonly tipo: string;
  readonly datos?: unknown;
}

/** Evento ya en la agenda. `orden` desempata los que caen en el mismo instante. */
export interface EventoAgendado extends NuevoEvento {
  readonly orden: number;
}

/** Algo que el motor le avisa al resto del sistema (aviso push, borrador a redactar, etc.). */
export interface Salida {
  readonly tipo: string;
  readonly datos?: unknown;
}

export interface Estado<M> {
  /** Todo lo anterior a este instante ya se procesó (y lo de este instante hasta donde se llegó). */
  readonly avanzadoHasta: number;
  readonly azar: EstadoAzar;
  /** Cantidad de eventos agendados alguna vez; da el `orden` del siguiente. */
  readonly contadorEventos: number;
  /** Eventos pendientes, siempre ordenados por (en, orden). */
  readonly agenda: readonly EventoAgendado[];
  readonly mundo: M;
}

export interface ContextoManejador<M> {
  readonly mundo: M;
  readonly evento: EventoAgendado;
  readonly azar: EstadoAzar;
}

export interface ResultadoManejador<M> {
  readonly mundo: M;
  readonly azar: EstadoAzar;
  readonly nuevos?: readonly NuevoEvento[];
  readonly salidas?: readonly Salida[];
}

/** Regla del mundo para un tipo de evento. Debe ser pura. */
export type Manejador<M> = (ctx: ContextoManejador<M>) => ResultadoManejador<M>;
export type Manejadores<M> = Readonly<Record<string, Manejador<M>>>;

export interface EventoProcesado {
  readonly evento: EventoAgendado;
  readonly salidas: readonly Salida[];
}

export interface ResultadoAvance<M> {
  readonly estado: Estado<M>;
  readonly procesados: readonly EventoProcesado[];
  /** Salidas de todos los eventos procesados, en orden. */
  readonly salidas: readonly Salida[];
  /** `false` si se cortó por `maxEventos` y quedan eventos vencidos: llamar de nuevo. */
  readonly completo: boolean;
}

export interface OpcionesAvance {
  /** Tope de eventos por llamada (para procesar ausencias largas por tandas). */
  readonly maxEventos?: number;
}

export function estadoInicial<M>(semilla: number, ahoraMs: number, mundo: M): Estado<M> {
  return { avanzadoHasta: ahoraMs, azar: nuevoAzar(semilla), contadorEventos: 0, agenda: [], mundo };
}

function comparar(a: EventoAgendado, b: EventoAgendado): number {
  return a.en - b.en || a.orden - b.orden;
}

/** Agenda eventos nuevos. No pueden caer antes del punto al que ya se avanzó. */
export function agendar<M>(estado: Estado<M>, nuevos: readonly NuevoEvento[]): Estado<M> {
  if (nuevos.length === 0) return estado;
  let contador = estado.contadorEventos;
  const agregados: EventoAgendado[] = [];
  for (const n of nuevos) {
    if (!Number.isFinite(n.en)) throw new RangeError('El instante del evento debe ser un número finito');
    if (n.en < estado.avanzadoHasta) {
      throw new RangeError(`No se puede agendar "${n.tipo}" en el pasado (antes de ${estado.avanzadoHasta})`);
    }
    agregados.push({ ...n, orden: contador++ });
  }
  return { ...estado, contadorEventos: contador, agenda: [...estado.agenda, ...agregados].sort(comparar) };
}

/** Instante del próximo evento pendiente (para `proximoEvento` del mundo), o `undefined`. */
export function proximoEvento<M>(estado: Estado<M>): number | undefined {
  return estado.agenda[0]?.en;
}

/**
 * Procesa en orden todos los eventos con `en <= hasta` y deja el reloj en `hasta`.
 * Los eventos que un manejador agenda dentro de la ventana también se procesan.
 */
export function avanzar<M>(
  estado: Estado<M>,
  hasta: number,
  manejadores: Manejadores<M>,
  opciones: OpcionesAvance = {},
): ResultadoAvance<M> {
  if (!Number.isFinite(hasta)) throw new RangeError('`hasta` debe ser un número finito');
  if (hasta < estado.avanzadoHasta) throw new RangeError('No se puede avanzar hacia atrás en el tiempo');
  const tope = opciones.maxEventos ?? Number.POSITIVE_INFINITY;

  let { mundo, azar, contadorEventos } = estado;
  let agenda = estado.agenda;
  let avanzadoHasta = estado.avanzadoHasta;
  const procesados: EventoProcesado[] = [];

  while (agenda.length > 0 && agenda[0]!.en <= hasta) {
    if (procesados.length >= tope) {
      return {
        estado: { avanzadoHasta, azar, contadorEventos, agenda, mundo },
        procesados,
        salidas: procesados.flatMap((p) => p.salidas),
        completo: false,
      };
    }
    const [evento, ...resto] = agenda as [EventoAgendado, ...EventoAgendado[]];
    const manejador = manejadores[evento.tipo];
    if (!manejador) throw new Error(`No hay manejador para el evento "${evento.tipo}"`);
    const r = manejador({ mundo, evento, azar });

    mundo = r.mundo;
    azar = r.azar;
    avanzadoHasta = evento.en;
    const nuevos: EventoAgendado[] = [];
    for (const n of r.nuevos ?? []) {
      if (!Number.isFinite(n.en) || n.en < evento.en) {
        throw new RangeError(`"${evento.tipo}" agendó "${n.tipo}" antes de su propio instante`);
      }
      nuevos.push({ ...n, orden: contadorEventos++ });
    }
    agenda = nuevos.length ? [...resto, ...nuevos].sort(comparar) : resto;
    procesados.push({ evento, salidas: r.salidas ?? [] });
  }

  return {
    estado: { avanzadoHasta: hasta, azar, contadorEventos, agenda, mundo },
    procesados,
    salidas: procesados.flatMap((p) => p.salidas),
    completo: true,
  };
}
