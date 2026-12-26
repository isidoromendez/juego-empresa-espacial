/**
 * Series de naves generadas a partir de parámetros físicos, sin catálogo escrito a mano (docs/arquitectura-activos.md, 1.1).
 * Cada astillero tiene su propio estilo (rendimiento del motor, cuánto cobra), así que sus series difieren. El tanque no se
 * elige: sale de la ecuación del cohete para el delta V con el que se diseña la nave. Determinístico por semilla.
 */
import { type EstadoAzar, siguiente } from '@light-delay/comun';
import { propelenteParaDeltaV } from './fisica.js';
import type { Capacidad, Serie } from './tipos.js';

export interface EstiloDeAstillero {
  readonly prefijo: string;
  /** Rango de Isp de sus motores (s). */
  readonly isp: readonly [number, number];
  /** Créditos por kilo de masa seca al fabricar (su manera de cobrar). */
  readonly creditosPorKg: number;
}

export interface PerfilDeSerie {
  readonly nombre: string;
  readonly capacidades: readonly Capacidad[];
  readonly masaSeca: readonly [number, number];
  readonly bodega: readonly [number, number];
  /** Delta V de diseño (m/s). */
  readonly deltaV: readonly [number, number];
  /** Relación empuje/peso de diseño con el tanque lleno (más alta = más ágil). */
  readonly empujePeso: readonly [number, number];
}

export const entre = (azar: EstadoAzar, [a, b]: readonly [number, number]): { valor: number; azar: EstadoAzar } => {
  const s = siguiente(azar);
  return { valor: a + (b - a) * s.valor, azar: s.azar };
};
const redondeo = (x: number, paso: number) => Math.round(x / paso) * paso;

/** Genera una serie: masa seca, bodega y motor salen de rangos físicos; el tanque, de la ecuación del cohete. */
export function generarSerie(args: { readonly id: string; readonly astilleroId: string; readonly estilo: EstiloDeAstillero; readonly perfil: PerfilDeSerie; readonly azar: EstadoAzar }): { readonly serie: Serie; readonly azar: EstadoAzar } {
  let azar = args.azar;
  const sortear = (r: readonly [number, number]) => {
    const x = entre(azar, r);
    azar = x.azar;
    return x.valor;
  };
  const masaSecaKg = redondeo(sortear(args.perfil.masaSeca), 100);
  const bodegaKg = redondeo(sortear(args.perfil.bodega), 100);
  const ispS = Math.round(sortear(args.estilo.isp));
  const deltaVDeDisenoMs = redondeo(sortear(args.perfil.deltaV), 50);
  const empujePeso = sortear(args.perfil.empujePeso);
  // Se diseña con la bodega a medias: el tanque sale de lo que pide ese delta V.
  const tanqueKg = redondeo(propelenteParaDeltaV({ ispS, masaSecaYCargaKg: masaSecaKg + bodegaKg / 2, deltaVMs: deltaVDeDisenoMs }), 100);
  const pesoLleno = (masaSecaKg + bodegaKg / 2 + tanqueKg) * 9.80665;
  const empujeN = redondeo(pesoLleno * empujePeso, 1000);
  const precioDeLista = redondeo(masaSecaKg * args.estilo.creditosPorKg, 1000);
  return {
    serie: { id: args.id, astilleroId: args.astilleroId, nombre: `${args.estilo.prefijo} ${args.perfil.nombre}`, capacidades: args.perfil.capacidades, masaSecaKg, empujeN, ispS, tanqueKg, bodegaKg, deltaVDeDisenoMs, precioDeLista },
    azar,
  };
}
