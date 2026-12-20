/**
 * A qué cambios del entorno se le avisa a cada miembro (docs/arquitectura-miembros-y-modelos.md, sección 11). Cada miembro se
 * suscribe a lo que le toca según su puesto, y esa suscripción es parte de su memoria: si no dijo otra cosa, vale la base de su
 * puesto; si el dueño o él mismo la cambian, vale lo que quedó guardado. El motor no decide quién atiende un tema por el
 * nombre del puesto: lo decide la suscripción. Funciones puras.
 */
import type { DatosMundo, Persona } from './nucleo.js';

export const TEMAS_DE_ENTORNO = ['pedidos', 'naves', 'su-nave', 'gente', 'clima-espacial'] as const;
export type TemaDeEntorno = (typeof TEMAS_DE_ENTORNO)[number];
export const esTemaDeEntorno = (t: unknown): t is TemaDeEntorno => (TEMAS_DE_ENTORNO as readonly unknown[]).includes(t);

/** La suscripción de partida de cada puesto, la de la tabla de la sección 11 (decidida por Isidoro). Un puesto que no figura no se suscribe a nada. */
const BASE_POR_PUESTO: readonly (readonly [RegExp, readonly TemaDeEntorno[]])[] = [
  [/operaciones/i, ['pedidos', 'naves']],
  [/rrhh|recursos humanos/i, ['gente']],
  [/piloto/i, ['su-nave', 'clima-espacial']],
];

export function suscripcionBaseDe(puesto: string): readonly TemaDeEntorno[] {
  return BASE_POR_PUESTO.find(([re]) => re.test(puesto))?.[1] ?? [];
}

/** A qué temas está suscripta la persona: lo que guardó su memoria (`suscripciones`) o, si no hay nada, la base de su puesto. */
export const suscripcionesDe = (p: Persona): readonly TemaDeEntorno[] => p.suscripciones ?? suscripcionBaseDe(p.puesto);

/** Los miembros de la empresa a quienes se les avisa de ese tema, en orden estable. Los candidatos no cuentan. */
export function suscriptoresDe(mundo: DatosMundo, empresaId: string, tema: TemaDeEntorno): readonly Persona[] {
  return Object.values(mundo.personas)
    .filter((p) => p.empresaId === empresaId && !p.candidatura && suscripcionesDe(p).includes(tema))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Quien atiende el tema en la empresa (el primero suscripto), si hay alguien. Si no hay, decide el dueño. */
export const quienAtiende = (mundo: DatosMundo, empresaId: string, tema: TemaDeEntorno): Persona | undefined => suscriptoresDe(mundo, empresaId, tema)[0];
