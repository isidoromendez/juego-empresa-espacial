/**
 * Herramientas (docs/arquitectura-activos.md, 1.1): un cálculo puro con nombre, entradas y salidas que un miembro invoca como
 * función. El módulo de cada dominio registra las suyas y cada organización ofrece a sus miembros solo las que tiene; por
 * ahora todas las empresas reciben las básicas de su rubro (comprar o mejorar herramientas queda para después). Una
 * herramienta no decide nada: calcula, y la persona decide. Todo puro.
 */
import { cargaMaximaParaDeltaV, deltaVDisponible, propelenteParaDeltaV } from './fisica.js';

export interface DescriptorDeHerramienta {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string;
  /** Nombre del parámetro y su tipo dicho en palabras ("numero", "texto"). */
  readonly parametros: Readonly<Record<string, string>>;
}

export const HERRAMIENTA_CALCULADORA_DE_SALIDAS = 'calculadora-de-salidas';
export const HERRAMIENTA_CALCULADORA_DE_CARGA = 'calculadora-de-carga';
export const HERRAMIENTA_CONSULTA_DE_COMBUSTIBLE = 'consulta-de-combustible';
export const HERRAMIENTA_LIBRO_DE_CUENTAS = 'libro-de-cuentas';

/** Las herramientas básicas de logística (decidido el 26/12/2026). Otros rubros traen las suyas con datos. */
export const HERRAMIENTAS_BASICAS_DE_LOGISTICA: readonly DescriptorDeHerramienta[] = [
  { id: HERRAMIENTA_CALCULADORA_DE_SALIDAS, nombre: 'Calculadora de salidas', descripcion: 'Cuánto costaría salir con una nave en un momento dado: delta V, combustible, llegada y si alcanza; o cuál es el momento más barato en un rango.', parametros: { activoId: 'texto', destino: 'texto', salidaMs: 'numero', cargaKg: 'numero' } },
  { id: HERRAMIENTA_CALCULADORA_DE_CARGA, nombre: 'Calculadora de carga', descripcion: 'Cuánta carga puede llevar una nave para un delta V dado con el combustible que tiene o que podría cargar, y cuánto combustible hace falta para una carga dada.', parametros: { activoId: 'texto', deltaVMs: 'numero', cargaKg: 'numero' } },
  { id: HERRAMIENTA_CONSULTA_DE_COMBUSTIBLE, nombre: 'Consulta de combustible', descripcion: 'Qué estaciones hay, cuánto combustible tiene cada una, a qué precio y hasta dónde se llega con lo que se cargue.', parametros: { lugar: 'texto' } },
  { id: HERRAMIENTA_LIBRO_DE_CUENTAS, nombre: 'Libro de cuentas', descripcion: 'La caja de la empresa, lo que debe y lo que le deben, y los acuerdos abiertos.', parametros: {} },
];

/** Qué herramientas ofrece una organización a sus miembros (por ahora, las básicas de logística para todas las empresas de jugador). */
export function herramientasDe(organizacionId: string, rubro: string): readonly DescriptorDeHerramienta[] {
  void organizacionId;
  void rubro; // hoy todas reciben las mismas; cuando cada organización tenga las suyas, se decide acá
  return HERRAMIENTAS_BASICAS_DE_LOGISTICA;
}

export interface FisicaParaCalcular {
  readonly masaSecaKg: number;
  readonly ispS: number;
  readonly tanqueKg: number;
  readonly bodegaKg: number;
  readonly combustibleKg: number;
}

export interface ResultadoDeCarga {
  /** Lo que se calculó, en lenguaje de números y unidades para quien lo lee. */
  readonly cargaMaximaKg: number;
  /** Con el combustible que hay hoy en el tanque. */
  readonly cargaMaximaConElCombustibleDeHoyKg: number;
  /** Combustible que haría falta para el delta V con la carga pedida (null si no se pidió carga o no entra en el tanque). */
  readonly combustibleNecesarioKg: number | null;
  readonly entraEnElTanque: boolean | null;
  readonly deltaVConLaCargaPedidoMs: number | null;
}

/**
 * Calculadora de carga: con la nave así como es, cuánta carga puede llevar para un delta V (con el tanque lleno y con lo que
 * tiene hoy) y, si se pide una carga, cuánto combustible exige. No elige: muestra el cálculo.
 */
export function calculadoraDeCarga(f: FisicaParaCalcular, entradas: { readonly deltaVMs: number; readonly cargaKg?: number | undefined }): ResultadoDeCarga {
  const base = { ispS: f.ispS, masaSecaKg: f.masaSecaKg, bodegaKg: f.bodegaKg, deltaVMs: entradas.deltaVMs };
  const pedida = entradas.cargaKg;
  const necesario = pedida === undefined ? null : propelenteParaDeltaV({ ispS: f.ispS, masaSecaYCargaKg: f.masaSecaKg + pedida, deltaVMs: entradas.deltaVMs });
  return {
    cargaMaximaKg: Math.floor(cargaMaximaParaDeltaV({ ...base, propelenteKg: f.tanqueKg })),
    cargaMaximaConElCombustibleDeHoyKg: Math.floor(cargaMaximaParaDeltaV({ ...base, propelenteKg: f.combustibleKg })),
    combustibleNecesarioKg: necesario === null ? null : Math.ceil(necesario),
    entraEnElTanque: necesario === null ? null : necesario <= f.tanqueKg && (pedida ?? 0) <= f.bodegaKg,
    deltaVConLaCargaPedidoMs: pedida === undefined ? null : Math.floor(deltaVDisponible({ ispS: f.ispS, masaSecaYCargaKg: f.masaSecaKg + pedida, propelenteKg: f.combustibleKg })),
  };
}
