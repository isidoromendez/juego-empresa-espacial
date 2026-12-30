/**
 * Cómo decide el gerente de operaciones (paso 2 del plan de los miembros, 17/12/2026). Todo lo de acá es
 * **propuesta**: lo decidido es el principio (nadie decide por reglas fijas: cada miembro resuelve solo,
 * consulta al dueño o espera según su personalidad y lo que el dueño le fue diciendo), no estas cuentas.
 *
 * Funciones puras. El azar entra por parámetro: dos gerentes iguales pueden dudar distinto, pero con la misma
 * semilla el mundo se repite igual.
 */
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import type { DatosMundo, Nucleo, Persona } from './nucleo.js';

const MIN = 60_000;
const HORA = 60 * MIN;


/** A quién se le pide la reflexión periódica: a quien lleva cada empresa con dueño humano. Si le toca o no lo sabe el proveedor. */
export function miembrosParaReflexionar(nucleo: Nucleo): readonly string[] {
  const ids: string[] = [];
  for (const e of Object.values(nucleo.mundo.empresas)) {
    if (e.duenoUid === null) continue;
    const g = gerenteDe(nucleo.mundo, e.id);
    if (g) ids.push(g.id);
  }
  return ids;
}

/** Quién lleva la empresa: el primer miembro, que nace con ella y se ocupa de cualquier ámbito (`mundo.primerMiembroId`); no depende del nombre de ningún puesto. Si no hay, no hay despertador diario por defecto. */
export const gerenteDe = (mundo: DatosMundo, empresaId: string): Persona | undefined => {
  const id = mundo.llevaLaEmpresaId ?? mundo.primerMiembroId;
  const p = id ? mundo.personas[id] : undefined;
  return p && p.empresaId === empresaId ? p : undefined;
};

/** (propuesta) Cuánto tarda en llegar a mirar algo nuevo: entre media hora y dos horas. Es el tiempo que pasa hasta que se lo despierta; qué hace con eso lo decide él. */
export function demoraDeRevisionMs(azar: EstadoAzar): { readonly valor: number; readonly azar: EstadoAzar } {
  const s = enteroEntre(azar, 30 * MIN, 2 * HORA);
  return { valor: s.valor, azar: s.azar };
}

/**
 * Lo que el motor entiende de los criterios que dejó el dueño (la IA los interpreta una sola vez y los guarda
 * en `estructura`; el motor solo lee estas claves). (propuesta) Vocabulario:
 * - `autonomia`: `'decide-solo'` o `'consulta-siempre'`.
 * - `pagoMaximoSinConsultar`: créditos; por encima, consulta.
 * Ante dos datos que dicen cosas distintas manda el de mayor precedencia (lo último que dijo el dueño).
 */
export interface Criterios {
  readonly autonomia?: 'decide-solo' | 'consulta-siempre';
  readonly pagoMaximoSinConsultar?: number;
}

/** Cuánto dura el parte de una costumbre dicha por el dueño: breve, normal o completo (se guarda como costumbre del miembro; el motor ya no lo lee). */
export const LARGOS_DE_PARTE = ['breve', 'normal', 'completo'] as const;
export type LargoDeParte = (typeof LARGOS_DE_PARTE)[number];

export const PARTE_POR_DEFECTO_HORAS = 24;

/** Cada cuánto se vuelve a despertar al gerente por una nave que espera en la Luna (propuesta). */
export const REVISION_DE_NAVE_MS = 6 * HORA;
