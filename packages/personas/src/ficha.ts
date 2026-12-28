/**
 * La ficha de una persona dentro del proveedor: lo que el proveedor guarda y nadie más (decidido el 19/12/2026).
 * Personalidad, relaciones, memoria e historial. El puesto, el sueldo y la ubicación NO están acá: son de la empresa
 * y del entorno y llegan como datos en cada llamada. Todo puro.
 */
import type { Hecho, Historial } from './historial.js';
import type { MemoriaDeMiembro } from './memoria.js';
import { type Defecto, type Rasgos, type Relacion, RELACION_INICIAL, describirRelacion } from './personas.js';

export interface FichaDelProveedor {
  readonly personaId: string;
  readonly nombre: string;
  readonly estado: 'activa' | 'terminada';
  readonly creadaEnMs: number;
  readonly terminadaEnMs?: number | undefined;
  readonly motivoDeTerminacion?: string | undefined;
  /** Texto libre sobre cómo es, si se dio al crearla. */
  readonly descripcion?: string | undefined;
  /** Lo que pidió por mes al presentarse como candidato (créditos): una decisión suya, según cómo es y cómo está el mercado. Lo que cobra de verdad es de la empresa y no está acá. */
  readonly pretension?: number | undefined;
  /** Qué le toca a esta persona en su puesto y qué no (lo escribe el modelo al darla de alta con su puesto). Llega en cada despertar. */
  readonly funcion?: string | undefined;
  readonly rasgos: Rasgos;
  readonly defectos: readonly Defecto[];
  /** Relación con cada dueño o empresa. */
  readonly relaciones: Readonly<Record<string, Relacion>>;
  readonly memoria: MemoriaDeMiembro;
  readonly historial: Historial;
}

export const memoriaVacia = (personaId: string): MemoriaDeMiembro => ({ personaId, datos: [] });
export const historialVacio = (personaId: string): Historial => ({ personaId, totales: {}, porSujeto: {}, recientes: [] });

export const relacionCon = (f: FichaDelProveedor, duenoId: string): Relacion => f.relaciones[duenoId] ?? RELACION_INICIAL;

/** Lo que el cliente puede saber de la persona: nunca rasgos, defectos ni números de relación. */
export function fichaPublica(f: FichaDelProveedor, duenoId?: string): {
  readonly personaId: string;
  readonly nombre: string;
  readonly estado: 'activa' | 'terminada';
  readonly descripcion?: string;
  readonly relacion?: string;
} {
  return {
    personaId: f.personaId,
    nombre: f.nombre,
    estado: f.estado,
    ...(f.descripcion ? { descripcion: f.descripcion } : {}),
    ...(duenoId ? { relacion: describirRelacion(relacionCon(f, duenoId)).join('; ') } : {}),
  };
}

export type { Hecho };
