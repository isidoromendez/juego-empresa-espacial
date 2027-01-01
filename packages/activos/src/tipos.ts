/**
 * Activos (docs/arquitectura-activos.md, secciones 1.1 y 2): un activo es una combinación de capacidades, no una clase. El
 * proveedor es dueño de lo que el activo **es**: su serie, su tanque y combustible actual, su condición y su historial. El
 * motor del juego es dueño de dónde y cuándo está. Todo puro.
 */
import type { Averia } from '@light-delay/contrato';

export const CAPACIDADES = ['propulsion', 'bodega', 'tanque', 'surtidor', 'taller', 'aterrizar', 'excavar', 'calculo', 'produccion'] as const;
export type Capacidad = (typeof CAPACIDADES)[number];

/** Un tipo de vehículo fabricado por un astillero: todas sus unidades nacen con estas especificaciones. */
export interface Serie {
  readonly id: string;
  readonly astilleroId: string;
  readonly nombre: string;
  readonly capacidades: readonly Capacidad[];
  readonly masaSecaKg: number;
  readonly empujeN: number;
  /** Impulso específico del motor (s): el rendimiento. */
  readonly ispS: number;
  /** Cuánto propelente entra en el tanque. */
  readonly tanqueKg: number;
  /** Cuánta carga entra en la bodega. */
  readonly bodegaKg: number;
  /** Delta V (m/s) con el que se diseñó, con la bodega a medias. */
  readonly deltaVDeDisenoMs: number;
  /** Precio de lista de una unidad nueva (créditos): sale de la masa y de cuánto cobra el astillero. */
  readonly precioDeLista: number;
  /** Solo de los productores: cuánto propelente puede producir por día como máximo. */
  readonly ritmoDeProduccionKgPorDia?: number;
}

export interface DefectoLatente {
  readonly componente: 'motor' | 'tanque' | 'aviónica' | 'estructura';
  /** Probabilidad de que se active en cada uso. Oculto: nadie lo ve hasta que pasa. */
  readonly probabilidadPorUso: number;
  /** Lo que será la falla si se activa: cuánto afecta, si se arregla a bordo y cuánto pesan los repuestos. */
  readonly gravedad: number;
  readonly reparableABordo: boolean;
  readonly repuestosKg: number;
}

export interface EventoDeUnidad {
  /** Identifica los incidentes (fallas, tormentas) para avisarlos una sola vez. */
  readonly id?: string;
  readonly enMs: number;
  readonly tipo: 'fabricada' | 'traspaso' | 'quemado' | 'carga' | 'averia' | 'reparacion' | 'imprevisto';
  readonly nota: string;
}

/** Una nave, vehículo o estación concreta. Nace de una serie y se diferencia con el uso. */
export interface Unidad {
  readonly id: string;
  readonly serieId: string;
  /** Organización dueña. */
  readonly duenoId: string;
  /** 0 a 1: 1 = como nueva. Baja con el uso y sube con las reparaciones. */
  readonly condicion: number;
  readonly defectos: readonly DefectoLatente[];
  /** Combustible que hay hoy en su tanque (kg). Vive en la unidad, no en la empresa. */
  readonly combustibleKg: number;
  readonly historial: readonly EventoDeUnidad[];
  /** Fallas activas, sin reparar. */
  readonly averias?: readonly Averia[];
  /** Repuestos que lleva a bordo (kg). */
  readonly repuestosKg?: number;
  /** Quién la usa si no es la dueña (alquilada): la organización que la alquila. */
  readonly usuarioId?: string;
  /** Escasez de combustible (solo productores): hasta cuándo dura y qué fracción de su ritmo pierde. */
  readonly escasezHastaMs?: number;
  readonly escasezPerdida?: number;
  /** Solo de los productores: lo que queda en la reserva natural (finita). Lo que se produce sale de acá y entra al tanque. */
  readonly reservaKg?: number;
  /** Solo de los productores: hasta cuándo se produjo (ms de juego). */
  readonly produccionAlMs?: number;
}
