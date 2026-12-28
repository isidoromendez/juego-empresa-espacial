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
  /** Qué funciones del juego son de su puesto ('todas' para un puesto general). Sin esto, ve el catálogo completo. Lo marca el modelo al darla de alta. */
  readonly funcionesPropias?: 'todas' | readonly string[] | undefined;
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

/** Funciones que son de cualquier puesto: hablar con un compañero no es especialidad de nadie. */
const FUNCIONES_DE_TODOS: ReadonlySet<string> = new Set(['escribir-a-companero']);

/** Texto de lo que no es del puesto: el motivo que ve el miembro. */
export const MOTIVO_NO_ES_DE_TU_PUESTO = 'No es de tu puesto: avisale a tu jefe o jefa, o a quien le toque.';

/**
 * El catálogo que ve este miembro: las funciones que no son de su puesto salen "no disponible" (y por eso se rechazan aunque las
 * proponga). Se habilitan si su jefe o jefa se lo dijo ("habilita": nombre de la función, en un criterio). Sin lista marcada, no se toca.
 */
export function catalogoDelPuesto<F extends { readonly nombre: string; readonly estado: string; readonly motivoNoDisponible?: string | undefined }>(catalogo: readonly F[], f: Pick<FichaDelProveedor, 'funcionesPropias' | 'memoria'>, ahoraMs: number): readonly F[] {
  const propias = f.funcionesPropias;
  if (propias === undefined || propias === 'todas') return catalogo;
  const habilitadas = new Set(
    f.memoria.datos
      .filter((d) => d.clase === 'criterio' && (d.venceMs === undefined || ahoraMs < d.venceMs))
      .flatMap((d) => String(d.estructura?.['habilita'] ?? '').split(',').map((x) => x.trim()))
      .filter(Boolean),
  );
  return catalogo.map((x) => (propias.includes(x.nombre) || habilitadas.has(x.nombre) || FUNCIONES_DE_TODOS.has(x.nombre) ? x : { ...x, estado: 'no-disponible', motivoNoDisponible: MOTIVO_NO_ES_DE_TU_PUESTO }));
}
