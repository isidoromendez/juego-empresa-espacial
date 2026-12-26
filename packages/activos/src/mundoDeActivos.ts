/**
 * Los activos del mundo al arrancar (docs/arquitectura-activos.md, 1.1 y 1.2): cada astillero con sus series y unidades en
 * stock, el arrendador con naves usadas, las lanzadoras con sus vehículos, las estaciones con su tanque y el taller con su
 * planta. Todo sale de parámetros físicos: no hay catálogo escrito a mano. Determinístico por semilla.
 */
import { type EstadoAzar } from '@light-delay/comun';
import { type EstiloDeAstillero, type PerfilDeSerie, generarSerie } from './series.js';
import { generarUnidad } from './unidades.js';
import type { Serie, Unidad } from './tipos.js';

export interface OrganizacionParaActivos {
  readonly id: string;
  readonly funcion: string;
  readonly cuerpo?: 'tierra' | 'luna' | undefined;
}

export interface ActivosDelMundo {
  readonly series: readonly Serie[];
  readonly unidades: readonly Unidad[];
  readonly azar: EstadoAzar;
}

const NAVE = ['propulsion', 'bodega', 'tanque'] as const;
const PERFILES_DE_ASTILLERO: readonly PerfilDeSerie[] = [
  { nombre: 'Remolcador', capacidades: NAVE, masaSeca: [7_000, 11_000], bodega: [1_500, 3_500], deltaV: [4_500, 5_500], empujePeso: [0.25, 0.5] },
  { nombre: 'Carguero', capacidades: NAVE, masaSeca: [14_000, 22_000], bodega: [6_000, 10_000], deltaV: [4_200, 5_000], empujePeso: [0.2, 0.4] },
];
/** Cada astillero trabaja a su manera: uno conservador y barato, el otro de motores más eficientes y más caro. */
const ESTILOS: Readonly<Record<number, EstiloDeAstillero>> = {
  0: { prefijo: 'Kepler', isp: [330, 360], creditosPorKg: 70 },
  1: { prefijo: 'Hadley', isp: [360, 440], creditosPorKg: 95 },
};
const LANZADOR_DE: Readonly<Record<'tierra' | 'luna', PerfilDeSerie>> = {
  tierra: { nombre: 'Lanzador de superficie terrestre', capacidades: ['propulsion', 'bodega', 'tanque', 'aterrizar'], masaSeca: [25_000, 40_000], bodega: [4_000, 8_000], deltaV: [9_400, 10_000], empujePeso: [1.3, 1.6] },
  luna: { nombre: 'Lanzador de superficie lunar', capacidades: ['propulsion', 'bodega', 'tanque', 'aterrizar'], masaSeca: [8_000, 14_000], bodega: [2_000, 4_000], deltaV: [1_900, 2_300], empujePeso: [1.1, 1.4] },
};
const ESTILO_DE_LANZADORA: EstiloDeAstillero = { prefijo: 'Lanzadora', isp: [340, 380], creditosPorKg: 60 };
/** Tanque de una estación de carga y de una refinería (kg de propelente que puede almacenar). */
export const TANQUE_DE_ESTACION_KG = 400_000;
/** Productores: reserva natural finita (muy grande), tanque de salida y ritmo máximo por día. */
export const RESERVA_DE_PRODUCTOR_KG = 60_000_000;
export const TANQUE_DE_PRODUCTOR_KG = 2_000_000;
export const RITMO_DE_PRODUCTOR_KG_POR_DIA: Readonly<Record<'tierra' | 'luna', number>> = { tierra: 120_000, luna: 40_000 };

/** Lo que vale hoy una unidad: la de lista, rebajada por su condición. */
export const valorDeUnidad = (serie: Serie, unidad: Unidad): number => Math.round((serie.precioDeLista * (0.4 + 0.6 * unidad.condicion)) / 1000) * 1000;

export function generarActivosDelMundo(args: { readonly organizaciones: readonly OrganizacionParaActivos[]; readonly azar: EstadoAzar; readonly enMs: number }): ActivosDelMundo {
  let azar = args.azar;
  const series: Serie[] = [];
  const unidades: Unidad[] = [];
  let n = 0;
  const nuevaSerie = (astilleroId: string, estilo: EstiloDeAstillero, perfil: PerfilDeSerie): Serie => {
    const r = generarSerie({ id: `serie-${series.length + 1}`, astilleroId, estilo, perfil, azar });
    azar = r.azar;
    series.push(r.serie);
    return r.serie;
  };
  const nuevaUnidad = (serie: Serie, duenoId: string, usada: boolean, combustibleKg = 0): void => {
    const r = generarUnidad({ id: `u-${++n}`, serie, duenoId, enMs: args.enMs, usada, azar });
    azar = r.azar;
    unidades.push({ ...r.unidad, combustibleKg });
  };

  const astilleros = args.organizaciones.filter((o) => o.funcion === 'astillero');
  const seriesDeAstillero = new Map<string, Serie[]>();
  astilleros.forEach((a, i) => {
    const propias = PERFILES_DE_ASTILLERO.map((p) => nuevaSerie(a.id, ESTILOS[i % 2]!, p));
    seriesDeAstillero.set(a.id, propias);
    for (const s of propias) for (let k = 0; k < 2; k++) nuevaUnidad(s, a.id, false);
  });
  // El arrendador tiene naves usadas de la serie más chica del primer astillero (las más baratas del mundo).
  const arrendador = args.organizaciones.find((o) => o.funcion === 'arrendador');
  const baratas = [...series].filter((s) => s.capacidades.includes('propulsion')).sort((a, b) => a.precioDeLista - b.precioDeLista)[0];
  if (arrendador && baratas) for (let k = 0; k < 4; k++) nuevaUnidad(baratas, arrendador.id, true);
  for (const l of args.organizaciones.filter((o) => o.funcion === 'lanzadora')) {
    const s = nuevaSerie(l.id, ESTILO_DE_LANZADORA, LANZADOR_DE[l.cuerpo ?? 'tierra']);
    for (let k = 0; k < 2; k++) nuevaUnidad(s, l.id, false);
  }
  for (const e of args.organizaciones.filter((o) => o.funcion === 'estacion-de-carga')) {
    const serie: Serie = { id: `serie-${series.length + 1}`, astilleroId: e.id, nombre: `Estación de carga ${e.cuerpo === 'luna' ? 'lunar' : 'terrestre'}`, capacidades: ['surtidor', 'tanque', 'bodega'], masaSecaKg: 80_000, empujeN: 0, ispS: 0, tanqueKg: TANQUE_DE_ESTACION_KG, bodegaKg: 20_000, deltaVDeDisenoMs: 0, precioDeLista: 0 };
    series.push(serie);
    nuevaUnidad(serie, e.id, false, 0);
  }
  for (const p of args.organizaciones.filter((o) => o.funcion === 'productor-de-combustible')) {
    const cuerpo = p.cuerpo ?? 'tierra';
    const serie: Serie = { id: `serie-${series.length + 1}`, astilleroId: p.id, nombre: `Planta de combustible ${cuerpo === 'luna' ? 'lunar' : 'terrestre'}`, capacidades: ['produccion', 'surtidor', 'tanque'], masaSecaKg: 120_000, empujeN: 0, ispS: 0, tanqueKg: TANQUE_DE_PRODUCTOR_KG, bodegaKg: 0, deltaVDeDisenoMs: 0, precioDeLista: 0, ritmoDeProduccionKgPorDia: RITMO_DE_PRODUCTOR_KG_POR_DIA[cuerpo] };
    series.push(serie);
    const r = generarUnidad({ id: `u-${++n}`, serie, duenoId: p.id, enMs: args.enMs, usada: false, azar });
    azar = r.azar;
    unidades.push({ ...r.unidad, combustibleKg: TANQUE_DE_PRODUCTOR_KG, reservaKg: RESERVA_DE_PRODUCTOR_KG, produccionAlMs: args.enMs });
  }
  const taller = args.organizaciones.find((o) => o.funcion === 'taller');
  if (taller) {
    const serie: Serie = { id: `serie-${series.length + 1}`, astilleroId: taller.id, nombre: 'Taller espacial', capacidades: ['taller'], masaSecaKg: 60_000, empujeN: 0, ispS: 0, tanqueKg: 0, bodegaKg: 0, deltaVDeDisenoMs: 0, precioDeLista: 0 };
    series.push(serie);
    nuevaUnidad(serie, taller.id, false);
  }
  return { series, unidades, azar };
}
