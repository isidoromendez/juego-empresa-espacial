/**
 * Los intereses de un miembro en la bandeja de eventos (docs/arquitectura-miembros-y-modelos.md, sección 23, etapa 3, propuesta).
 * Un interés es un dato de su memoria (clase `interes`): lo que le importa que le avisen, en sus palabras, con un filtro
 * exacto opcional y un vencimiento. No es código: alta, baja y vencimiento son operaciones sobre su memoria, como cualquier
 * otro dato. Hay dos clases: de área (permanente, viene con el rol) y propios (los pide el miembro, los baja él o vencen).
 * La versión del conjunto de intereses vigentes cambia con cualquier alta, baja o vencimiento: es lo que invalida el caché
 * del clasificador. Funciones puras: nada de reloj ni azar globales.
 */
import { CLASES_DE_INTERES, DIA_MS, FiltroDeInteres, type Interes, MAX_INTERESES_POR_MIEMBRO, MAX_LARGO_DE_INTERES, MAX_VIGENCIA_DE_INTERES_DIAS } from '@light-delay/contrato';
import { type DatoDeMemoria, type MemoriaDeMiembro, MemoriaInvalida, type OrigenDeDato, agregarDato, quitarDato, vigentes } from './memoria.js';

type ClaseDeInteres = (typeof CLASES_DE_INTERES)[number];

/** Lo que hace falta para dar de alta un interés. Sin `venceMs`, un interés propio vence al máximo de vigencia; uno de área no vence. */
export interface AltaDeInteres {
  readonly id: string;
  readonly clase: ClaseDeInteres;
  readonly texto: string;
  readonly filtro?: FiltroDeInteres;
  readonly venceMs?: number;
}

const CAMPOS_DEL_FILTRO = ['tipo', 'entidadTipo', 'entidadId', 'estado'] as const;
const esClase = (v: unknown): v is ClaseDeInteres => (CLASES_DE_INTERES as readonly unknown[]).includes(v);

/** Los intereses vigentes de un miembro, del más viejo al más nuevo. Un dato de interés mal formado se ignora. */
export function interesesDe(memoria: MemoriaDeMiembro, ahoraMs: number): readonly Interes[] {
  return vigentes(memoria, ahoraMs, 'interes').flatMap((d) => {
    const e = d.estructura ?? {};
    if (!esClase(e['clase'])) return [];
    const campos = Object.fromEntries(CAMPOS_DEL_FILTRO.flatMap((c) => (typeof e[c] === 'string' ? [[c, e[c]]] : [])));
    const filtro = FiltroDeInteres.safeParse(campos);
    if (!filtro.success) return [];
    return [{ id: d.id, personaId: memoria.personaId, clase: e['clase'], texto: d.texto, ...(Object.keys(filtro.data).length ? { filtro: filtro.data } : {}), desdeMs: d.desdeMs, ...(d.venceMs !== undefined ? { venceMs: d.venceMs } : {}) }];
  });
}

/** Un hash chico y determinístico (FNV-1a de 32 bits) en hexadecimal. Alcanza para detectar cambios; no es criptográfico. */
function hashChico(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * La versión del conjunto de intereses: sale de lo que vale ahora, así que cambia sola con cualquier alta, baja, cambio o
 * vencimiento, sin contador que mantener. Un conjunto vacío tiene siempre la misma versión.
 */
export function versionDeIntereses(intereses: readonly Interes[]): string {
  const firma = [...intereses]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => [i.id, i.clase, i.texto, JSON.stringify(i.filtro ?? null), i.desdeMs, i.venceMs ?? ''].join('|'))
    .join('\n');
  return `${intereses.length}-${hashChico(firma)}`;
}

/**
 * Da de alta (o corrige, si ya hay uno con ese id) un interés. Lo pone el juego, no el miembro, y tiene topes: texto no vacío
 * y de largo acotado, un máximo de intereses vigentes por miembro y, en los propios, una vigencia máxima (si pide más o no
 * dice, se le pone el máximo). Si no cumple, no se guarda y se explica por qué.
 */
export function altaDeInteres(memoria: MemoriaDeMiembro, alta: AltaDeInteres, ahoraMs: number): MemoriaDeMiembro {
  const texto = alta.texto.trim();
  if (!texto) throw new MemoriaInvalida('El interés no puede estar vacío.');
  if (texto.length > MAX_LARGO_DE_INTERES) throw new MemoriaInvalida(`El interés no puede pasar de ${MAX_LARGO_DE_INTERES} caracteres.`);
  if (!esClase(alta.clase)) throw new MemoriaInvalida('La clase del interés no existe.');
  const filtro = alta.filtro ? FiltroDeInteres.safeParse(alta.filtro) : undefined;
  if (filtro && !filtro.success) throw new MemoriaInvalida('El filtro del interés no es válido.');
  const otros = interesesDe(memoria, ahoraMs).filter((i) => i.id !== alta.id);
  if (otros.length >= MAX_INTERESES_POR_MIEMBRO) throw new MemoriaInvalida(`Ya tiene ${MAX_INTERESES_POR_MIEMBRO} intereses vigentes: hay que bajar alguno antes.`);
  const tope = ahoraMs + MAX_VIGENCIA_DE_INTERES_DIAS * DIA_MS;
  const venceMs = alta.clase === 'area' ? undefined : Math.min(alta.venceMs ?? tope, tope);
  if (venceMs !== undefined && venceMs <= ahoraMs) throw new MemoriaInvalida('El interés tiene que vencer a futuro.');
  const origen: OrigenDeDato = alta.clase === 'area' ? 'por-defecto' : 'miembro';
  const campos = Object.fromEntries(Object.entries(filtro?.success ? filtro.data : {}).filter(([, v]) => v !== undefined)) as Record<string, string>;
  const dato: DatoDeMemoria = { id: alta.id, clase: 'interes', texto, estructura: { clase: alta.clase, ...campos }, origen, desdeMs: ahoraMs, ...(venceMs !== undefined ? { venceMs } : {}) };
  return agregarDato(memoria, dato, ahoraMs);
}

/** Baja de un interés: la hace el propio miembro cuando se resolvió lo que esperaba. Solo toca datos de interés. */
export function bajaDeInteres(memoria: MemoriaDeMiembro, id: string): MemoriaDeMiembro {
  return memoria.datos.some((d) => d.id === id && d.clase === 'interes') ? quitarDato(memoria, id) : memoria;
}
