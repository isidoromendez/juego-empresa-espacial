/**
 * Fallas con causa (docs/ideas.md, 19): cada uso de una unidad pone a prueba **sus** defectos latentes, con más chances cuanto peor
 * está. Lo que se rompe tiene un efecto físico sobre la unidad hasta que alguien lo repare. Cuentas puras y determinísticas: nada
 * de esto decide qué hace la gente después.
 */
import type { Averia } from '@light-delay/contrato';
import type { DefectoLatente, Serie, Unidad } from './tipos.js';

type Componente = DefectoLatente['componente'];
type Rango = readonly [number, number];

/** Cómo falla cada componente (valores de partida, a calibrar): cuánto afecta, cuánto pesan los repuestos y qué chance hay de arreglarlo a bordo. */
export const MODOS_DE_FALLA: Readonly<Record<Componente, { readonly gravedad: Rango; readonly repuestosKg: Rango; readonly aBordo: number; readonly efecto: (g: number) => string }>> = {
  motor: { gravedad: [0.15, 0.3], repuestosKg: [60, 300], aBordo: 0.4, efecto: (g) => `el motor rinde un ${Math.round(g * 100)} % menos y gasta más propelente` },
  tanque: { gravedad: [0.1, 0.3], repuestosKg: [30, 150], aBordo: 0.6, efecto: (g) => `perdió el ${Math.round(g * 100)} % del combustible que tenía` },
  'aviónica': { gravedad: [0.5, 1.5], repuestosKg: [10, 50], aBordo: 0.8, efecto: (g) => `es un ${Math.round(g * 100)} % más probable que falle otra cosa` },
  estructura: { gravedad: [0.1, 0.3], repuestosKg: [150, 500], aBordo: 0.2, efecto: (g) => `la bodega admite un ${Math.round(g * 100)} % menos de carga` },
};

/** Un número entre 0 y 1 que sale de un texto: mismo texto, mismo resultado. */
export function azarDeTexto(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** Lo que un defecto va a ser si se activa. */
export function modoDeUnDefecto(clave: string, componente: Componente): Pick<DefectoLatente, 'gravedad' | 'reparableABordo' | 'repuestosKg'> {
  const m = MODOS_DE_FALLA[componente];
  const entre = ([a, b]: Rango, sal: string): number => a + (b - a) * azarDeTexto(`${clave}:${componente}:${sal}`);
  return { gravedad: Math.round(entre(m.gravedad, 'g') * 100) / 100, repuestosKg: Math.round(entre(m.repuestosKg, 'r') / 10) * 10, reparableABordo: azarDeTexto(`${clave}:${componente}:b`) < m.aBordo };
}

export const notaDeAveria = (a: Averia): string =>
  `Falla de ${a.componente} (${a.id}): ${MODOS_DE_FALLA[a.componente].efecto(a.gravedad)}. ${a.reparableABordo ? `Se puede reparar a bordo con ${a.repuestosKg} kg de repuestos, o en puerto.` : 'No se puede reparar a bordo: solo en puerto.'}`;

export const averiaDe = (d: DefectoLatente, id: string, enMs: number): Averia => ({ id, componente: d.componente, gravedad: d.gravedad, reparableABordo: d.reparableABordo, repuestosKg: d.repuestosKg, desdeMs: enMs });

/** La unidad después de sumarle unas fallas nuevas (la de tanque pierde combustible en el acto). */
export function conAverias(unidad: Unidad, nuevas: readonly Averia[], enMs: number): Unidad {
  if (!nuevas.length) return unidad;
  const perdida = nuevas.filter((a) => a.componente === 'tanque').reduce((s, a) => s + a.gravedad, 0);
  return {
    ...unidad,
    combustibleKg: Math.floor(unidad.combustibleKg * Math.max(0, 1 - perdida)),
    averias: [...(unidad.averias ?? []), ...nuevas],
    historial: [...unidad.historial, ...nuevas.map((a) => ({ id: a.id, enMs, tipo: 'averia' as const, nota: notaDeAveria(a) }))],
  };
}

/** Qué se rompe en este uso (`usoId` identifica el uso: el mismo uso da el mismo resultado). Lo que ya está roto no vuelve a romperse. */
export function fallasDeUnUso(unidad: Unidad, usoId: string, enMs: number, semilla: number): readonly Averia[] {
  const rotos = new Set((unidad.averias ?? []).map((a) => a.componente));
  const avionica = (unidad.averias ?? []).filter((a) => a.componente === 'aviónica').reduce((s, a) => s + a.gravedad, 0);
  return unidad.defectos
    .filter((d) => !rotos.has(d.componente) && azarDeTexto(`${semilla}:${unidad.id}:${usoId}:${d.componente}`) < d.probabilidadPorUso * (1 + 2 * (1 - unidad.condicion)) * (1 + avionica))
    .map((d) => averiaDe(d, `av-${unidad.id}-${d.componente}-${enMs}`, enMs));
}

/** Los números de la unidad tal como quedan con sus fallas. */
export function serieConFallas(serie: Serie, unidad: Unidad): Pick<Serie, 'ispS' | 'bodegaKg'> {
  const grave = (c: Componente): number => (unidad.averias ?? []).filter((a) => a.componente === c).reduce((s, a) => s + a.gravedad, 0);
  return { ispS: Math.round(serie.ispS * (1 - grave('motor'))), bodegaKg: Math.floor(serie.bodegaKg * (1 - grave('estructura'))) };
}
