/**
 * Lo que el proveedor entiende de la memoria de un miembro para el juego: los criterios que dejó el dueño y las
 * costumbres de trabajo. La IA los interpreta una sola vez y los guarda en `estructura`; acá solo se leen. Ante dos
 * datos que dicen cosas distintas manda el de mayor precedencia (lo último que dijo el dueño).
 */
import { type DatoDeMemoria, type MemoriaDeMiembro, porPrecedencia, vigentes } from './memoria.js';

export interface CriteriosDelDueno {
  readonly autonomia?: 'decide-solo' | 'consulta-siempre';
  readonly pagoMaximoSinConsultar?: number;
}

export const LARGOS_DE_PARTE_LEIDOS = ['breve', 'normal', 'completo'] as const;
export type LargoDeParteLeido = (typeof LARGOS_DE_PARTE_LEIDOS)[number];
export interface CostumbresDelMiembro {
  readonly parteCadaHoras?: number;
  readonly largoDelParte?: LargoDeParteLeido;
  /** Cuánto tarda en contestar un mensaje, además de la luz (segundos). Es un hábito de la persona. */
  readonly tiempoDeRespuestaS?: number;
  /** A qué cambios del entorno quiere que le avisen (nombres de temas; el juego descarta los que no conoce). Sin esto vale la base de su puesto. */
  readonly suscripciones?: readonly string[];
}

export function criteriosDe(memoria: MemoriaDeMiembro, ahoraMs: number): CriteriosDelDueno {
  const datos: readonly DatoDeMemoria[] = porPrecedencia(vigentes(memoria, ahoraMs, 'criterio').filter((d) => d.estructura !== undefined));
  let autonomia: CriteriosDelDueno['autonomia'];
  let pagoMaximoSinConsultar: number | undefined;
  for (const d of datos) {
    const e = d.estructura as Record<string, unknown>;
    if (autonomia === undefined && (e['autonomia'] === 'decide-solo' || e['autonomia'] === 'consulta-siempre')) autonomia = e['autonomia'];
    if (pagoMaximoSinConsultar === undefined && typeof e['pagoMaximoSinConsultar'] === 'number' && Number.isFinite(e['pagoMaximoSinConsultar'])) pagoMaximoSinConsultar = e['pagoMaximoSinConsultar'];
  }
  return { ...(autonomia ? { autonomia } : {}), ...(pagoMaximoSinConsultar !== undefined ? { pagoMaximoSinConsultar } : {}) };
}


export function costumbresDe(memoria: MemoriaDeMiembro, ahoraMs: number): CostumbresDelMiembro {
  // Cada clave se lee aparte: lo último que dijo el dueño de cada cosa, aunque lo anterior de otra cosa esté en otro dato.
  let parteCadaHoras: number | undefined;
  let largoDelParte: LargoDeParteLeido | undefined;
  let tiempoDeRespuestaS: number | undefined;
  let suscripciones: string[] | undefined;
  for (const d of porPrecedencia(vigentes(memoria, ahoraMs, 'costumbre').filter((x) => x.estructura !== undefined))) {
    const e = d.estructura as Record<string, unknown>;
    const h = e['parteCadaHoras'];
    if (parteCadaHoras === undefined && typeof h === 'number' && Number.isFinite(h) && h >= 0 && h <= 168) parteCadaHoras = h === 0 ? 0 : Math.max(1, Math.round(h));
    const t = e['tiempoDeRespuestaS'];
    if (tiempoDeRespuestaS === undefined && typeof t === 'number' && Number.isFinite(t) && t >= 5 && t <= 3600) tiempoDeRespuestaS = Math.round(t);
    const su = e['suscripciones'];
    if (suscripciones === undefined && typeof su === 'string' && su.length <= 60) suscripciones = [...new Set(su.split(/[\s,;]+/).filter((x) => x.length > 0 && x.length <= 30))].slice(0, 8); // una sola cadena: "pedidos, naves" (vacía = ningún aviso)
    const l = e['largoDelParte'];
    if (largoDelParte === undefined && LARGOS_DE_PARTE_LEIDOS.includes(l as LargoDeParteLeido)) largoDelParte = l as LargoDeParteLeido;
  }
  return { ...(parteCadaHoras !== undefined ? { parteCadaHoras } : {}), ...(largoDelParte !== undefined ? { largoDelParte } : {}), ...(tiempoDeRespuestaS !== undefined ? { tiempoDeRespuestaS } : {}), ...(suscripciones !== undefined ? { suscripciones } : {}) };
}

