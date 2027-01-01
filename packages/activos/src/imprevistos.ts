/**
 * Imprevistos (docs/arquitectura-activos.md, 1.4): tres, todos con causa física y disparador natural (probabilidad en el tiempo con
 * semilla determinística). El administrador puede forzar cualquiera. Acá solo hay cuentas puras: qué pasa de verdad con una unidad
 * y cuándo toca un imprevisto natural. Nada de esto decide qué hace la gente después.
 */
import type { Averia } from '@light-delay/contrato';
import { averiaDe, modoDeUnDefecto, notaDeAveria } from './averias.js';
import type { Serie, Unidad } from './tipos.js';

export const TIPOS_DE_IMPREVISTO = ['tormenta-solar', 'falla-de-componente', 'escasez-de-combustible'] as const;
export type TipoDeImprevisto = (typeof TIPOS_DE_IMPREVISTO)[number];

const DIA_MS = 86_400_000;

/** Probabilidad de que cada imprevisto ocurra en un día cualquiera (propuesta: valores de partida). */
export const PROBABILIDAD_DIARIA: Readonly<Record<TipoDeImprevisto, number>> = { 'tormenta-solar': 0.03, 'falla-de-componente': 0.03, 'escasez-de-combustible': 0.02 };
/** Daño de una tormenta solar a una nave que está viajando (expuesta) y a una que está en un puerto (abrigada). */
export const DANO_DE_TORMENTA = { expuesta: 0.12, abrigada: 0.01 } as const;
export const DANO_DE_FALLA = 0.25;
/** Los que ocurren solos: la falla de un componente no cae del cielo, sale del uso (ver `averias.ts`); solo la fuerza el administrador. */
export const IMPREVISTOS_NATURALES: readonly TipoDeImprevisto[] = ['tormenta-solar', 'escasez-de-combustible'];
/** Escasez: cuánto de su ritmo pierde el productor y por cuántos días. */
export const PERDIDA_DE_ESCASEZ = 0.6;
export const DIAS_DE_ESCASEZ = 10;

/** Un hash chico y estable para sortear sin estado: mismo mundo y mismo día, mismo resultado. */
export function azarDelDia(semilla: number, dia: number, clave: string): number {
  let h = (semilla ^ Math.imul(dia + 1, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < clave.length; i++) h = Math.imul(h ^ clave.charCodeAt(i), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h >>> 0) / 0x1_0000_0000;
}

export const diaDe = (ms: number): number => Math.floor(ms / DIA_MS);

export interface ImprevistoNatural {
  readonly id: string;
  readonly tipo: TipoDeImprevisto;
  readonly dia: number;
  /** Número entre 0 y 1 para elegir el objetivo entre los candidatos de forma determinística. */
  readonly eleccion: number;
}

/** Los imprevistos que le tocan al mundo en un día. */
export function imprevistosNaturalesDelDia(semilla: number, dia: number): readonly ImprevistoNatural[] {
  return IMPREVISTOS_NATURALES.filter((t) => azarDelDia(semilla, dia, `ocurre:${t}`) < PROBABILIDAD_DIARIA[t]).map((tipo) => ({ id: `imp:${tipo}:${dia}`, tipo, dia, eleccion: azarDelDia(semilla, dia, `objetivo:${tipo}`) }));
}

export const elegirEntre = <T>(candidatos: readonly T[], eleccion: number): T | undefined => (candidatos.length ? candidatos[Math.min(candidatos.length - 1, Math.floor(eleccion * candidatos.length))] : undefined);

export interface CambiosDeImprevisto {
  readonly condicion?: number;
  readonly escasezHastaMs?: number;
  readonly escasezPerdida?: number;
  readonly nota: string;
  /** La falla que activa, si activa alguna. */
  readonly averia?: Averia;
}

/** Qué le pasa a una unidad con un imprevisto. `undefined` si no le afecta (por ejemplo, escasez en una nave). */
export function efectoDeImprevisto(tipo: TipoDeImprevisto, unidad: Unidad, serie: Serie, enMs: number, expuesta = false): CambiosDeImprevisto | undefined {
  const baja = (d: number): number => Math.max(0.05, Math.round((unidad.condicion - d) * 100) / 100);
  if (tipo === 'tormenta-solar') {
    if (!serie.capacidades.includes('propulsion')) return undefined;
    const dano = expuesta ? DANO_DE_TORMENTA.expuesta : DANO_DE_TORMENTA.abrigada;
    return { condicion: baja(dano), nota: `Tormenta solar: ${expuesta ? 'la pescó en viaje' : 'la tomó abrigada en puerto'} y perdió ${Math.round(dano * 100)} puntos de condición.` };
  }
  if (tipo === 'falla-de-componente') {
    if (!serie.capacidades.includes('propulsion')) return undefined;
    const rotos = new Set((unidad.averias ?? []).map((a) => a.componente));
    const defecto = unidad.defectos.find((d) => !rotos.has(d.componente)) ?? (rotos.has('motor') ? undefined : { componente: 'motor' as const, probabilidadPorUso: 0, ...modoDeUnDefecto(unidad.id, 'motor') });
    if (!defecto) return undefined;
    const averia = averiaDe(defecto, `av-${unidad.id}-${defecto.componente}-${enMs}`, enMs);
    return { condicion: baja(DANO_DE_FALLA), averia, nota: notaDeAveria(averia) };
  }
  if (!serie.capacidades.includes('produccion')) return undefined;
  return { escasezHastaMs: enMs + DIAS_DE_ESCASEZ * DIA_MS, escasezPerdida: PERDIDA_DE_ESCASEZ, nota: `Escasez de combustible: pierde ${Math.round(PERDIDA_DE_ESCASEZ * 100)} % de su producción por ${DIAS_DE_ESCASEZ} días.` };
}
