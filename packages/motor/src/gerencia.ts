/**
 * Cómo decide el gerente de operaciones (paso 2 del plan de los miembros, 17/12/2026). Todo lo de acá es
 * **propuesta**: lo decidido es el principio (nadie decide por reglas fijas: cada miembro resuelve solo,
 * consulta al dueño o espera según su personalidad y lo que el dueño le fue diciendo), no estas cuentas.
 *
 * Funciones puras. El azar entra por parámetro: dos gerentes iguales pueden dudar distinto, pero con la misma
 * semilla el mundo se repite igual.
 */
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { type DatoDeMemoria, type MemoriaDeMiembro, porPrecedencia, vigentes } from '@light-delay/personas';
import type { DatosMundo, Persona } from './nucleo.js';
import { RELACION_INICIAL, type Relacion } from '@light-delay/personas';
import { type Contexto, efectosDePosturas } from '@light-delay/personas';

const MIN = 60_000;
const HORA = 60 * MIN;

/** Quién toma las decisiones de operaciones: quien tenga ese puesto en la empresa (si no hay, decide el dueño). */
export const esGerenteDeOperaciones = (p: Persona): boolean => /operaciones/i.test(p.puesto);

export const gerenteDe = (mundo: DatosMundo, empresaId: string): Persona | undefined =>
  Object.values(mundo.personas)
    .filter((p) => p.empresaId === empresaId && esGerenteDeOperaciones(p))
    .sort((a, b) => a.id.localeCompare(b.id))[0];

const acotar01 = (x: number) => Math.min(1, Math.max(0, x));

/** (propuesta) Cuánto tarda en mirar algo nuevo: entre media hora y tres horas y media; el disciplinado, antes. */
export function demoraDeRevisionMs(p: Persona, azar: EstadoAzar): { readonly valor: number; readonly azar: EstadoAzar } {
  const tope = Math.round((0.5 + 3 * (1 - p.rasgos.disciplina)) * HORA);
  const s = enteroEntre(azar, 30 * MIN, Math.max(30 * MIN, tope));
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

export function criteriosDe(memoria: MemoriaDeMiembro, ahoraMs: number): Criterios {
  const datos: readonly DatoDeMemoria[] = porPrecedencia(vigentes(memoria, ahoraMs, 'criterio').filter((d) => d.estructura !== undefined));
  let autonomia: Criterios['autonomia'];
  let pagoMaximoSinConsultar: number | undefined;
  for (const d of datos) {
    const e = d.estructura as Record<string, unknown>;
    if (autonomia === undefined && (e['autonomia'] === 'decide-solo' || e['autonomia'] === 'consulta-siempre')) autonomia = e['autonomia'];
    if (pagoMaximoSinConsultar === undefined && typeof e['pagoMaximoSinConsultar'] === 'number' && Number.isFinite(e['pagoMaximoSinConsultar'])) pagoMaximoSinConsultar = e['pagoMaximoSinConsultar'];
  }
  return { ...(autonomia ? { autonomia } : {}), ...(pagoMaximoSinConsultar !== undefined ? { pagoMaximoSinConsultar } : {}) };
}

/**
 * (propuesta) Qué tan a gusto está resolviendo solo, de 0 a 1: se anima el ambicioso y el poco cauteloso,
 * y un poco más el que confía en el dueño. Es la "personalidad" que decide si pregunta o resuelve.
 */
export function disposicionAResolverSolo(p: Persona, relacion: Relacion = RELACION_INICIAL): number {
  const r = p.rasgos;
  return acotar01(0.35 + 0.35 * r.ambicion + 0.25 * (1 - r.cautela) + 0.15 * relacion.confianza + 0.1 * (r.disciplina - 0.5));
}

/**
 * Las costumbres de trabajo del miembro (clase `costumbre` de su memoria; el motor solo lee estas claves). (propuesta)
 * - `parteCadaHoras`: cada cuánto te manda su parte (de 1 a 168; `0` = no manda). Sin costumbre dicha, uno por día.
 */
export const LARGOS_DE_PARTE = ['breve', 'normal', 'completo'] as const;
export type LargoDeParte = (typeof LARGOS_DE_PARTE)[number];

export interface Costumbres {
  readonly parteCadaHoras?: number;
  /** (propuesta) Qué tan largo es el parte: una línea, el resumen de siempre, o con el detalle de cada pedido en viaje. Sin costumbre dicha, `normal`. */
  readonly largoDelParte?: LargoDeParte;
}
export const PARTE_POR_DEFECTO_HORAS = 24;

export function costumbresDe(memoria: MemoriaDeMiembro, ahoraMs: number): Costumbres {
  // Cada clave se lee aparte: lo último que dijo el dueño de cada cosa, aunque lo anterior de otra cosa esté en otro dato.
  let parteCadaHoras: number | undefined;
  let largoDelParte: LargoDeParte | undefined;
  for (const d of porPrecedencia(vigentes(memoria, ahoraMs, 'costumbre').filter((x) => x.estructura !== undefined))) {
    const e = d.estructura as Record<string, unknown>;
    const h = e['parteCadaHoras'];
    if (parteCadaHoras === undefined && typeof h === 'number' && Number.isFinite(h) && h >= 0 && h <= 168) parteCadaHoras = h === 0 ? 0 : Math.max(1, Math.round(h));
    const l = e['largoDelParte'];
    if (largoDelParte === undefined && LARGOS_DE_PARTE.includes(l as LargoDeParte)) largoDelParte = l as LargoDeParte;
  }
  return { ...(parteCadaHoras !== undefined ? { parteCadaHoras } : {}), ...(largoDelParte !== undefined ? { largoDelParte } : {}) };
}

/**
 * Los criterios con que decide sobre un pedido: lo que dijo el dueño (criterio) manda; lo que el propio miembro
 * concluyó (postura de la familia `pedidos`) completa lo que el dueño no dijo. Una postura que dice "aceptar
 * solo" o "consultar" vale como autonomía, y su umbral como monto máximo sin consultar. (propuesta)
 */
export function criteriosParaPedido(memoria: MemoriaDeMiembro, contexto: Contexto, ahoraMs: number): { readonly criterios: Criterios; readonly prioridad?: string } {
  const dueno = criteriosDe(memoria, ahoraMs);
  const e = efectosDePosturas(memoria, 'pedidos', contexto, ahoraMs);
  const nivel = e['hace.nivel'];
  const umbral = e['hace.umbral'];
  const criterios: Criterios = {
    ...(nivel === 'aceptar-solo' ? { autonomia: 'decide-solo' as const } : nivel === 'consultar' ? { autonomia: 'consulta-siempre' as const } : {}),
    ...(typeof umbral === 'number' ? { pagoMaximoSinConsultar: umbral } : {}),
    ...dueno,
  };
  return { criterios, ...(typeof e['hace.prioridad'] === 'string' ? { prioridad: e['hace.prioridad'] } : {}) };
}

export type DecisionSobrePedido = 'aceptar' | 'consultar';

/** (propuesta) Qué tan importante le parece un pedido: de 0 (chico) a 1 (grande), según lo que paga. */
export const importanciaDelPedido = (pago: number): number => acotar01((pago - 30_000) / 30_000);

/**
 * Acepta un pedido que puede cumplir o se lo consulta al dueño. Una instrucción explícita del dueño le gana a
 * la personalidad; sin instrucción, decide su disposición (con un poco de azar: el mismo gerente no siempre
 * duda igual) frente a la importancia del pedido.
 */
export function decidirSobrePedido(p: Persona, relacion: Relacion, criterios: Criterios, pago: number, azar: EstadoAzar): { readonly decision: DecisionSobrePedido; readonly azar: EstadoAzar } {
  if (criterios.autonomia === 'consulta-siempre') return { decision: 'consultar', azar };
  if (criterios.autonomia === 'decide-solo') return { decision: 'aceptar', azar };
  if (criterios.pagoMaximoSinConsultar !== undefined) return { decision: pago > criterios.pagoMaximoSinConsultar ? 'consultar' : 'aceptar', azar };
  const ruido = enteroEntre(azar, -100, 100);
  const umbral = disposicionAResolverSolo(p, relacion) + ruido.valor / 1000; // ±0,1
  return { decision: importanciaDelPedido(pago) <= umbral ? 'aceptar' : 'consultar', azar: ruido.azar };
}

/** (propuesta) Cuánto espera una carga de vuelta antes de mandar la nave vacía: de 6 a 72 horas, más el que tiene ambición y aguante. */
export function pacienciaConLaNaveMs(p: Persona): number {
  const r = p.rasgos;
  return Math.round((6 + 66 * acotar01(0.6 * r.ambicion + 0.4 * (1 - r.cautela))) * HORA);
}

/** Cada cuánto vuelve a mirar si conviene seguir esperando (propuesta). */
export const REVISION_DE_NAVE_MS = 6 * HORA;

/** ¿Pregunta antes de resolver? Con instrucción del dueño, no hace falta; sin ella, el que se anima poco, sí. */
export function deberiaConsultar(p: Persona, relacion: Relacion, criterios: Criterios): boolean {
  if (criterios.autonomia === 'decide-solo') return false;
  if (criterios.autonomia === 'consulta-siempre') return true;
  return disposicionAResolverSolo(p, relacion) < 0.5;
}
