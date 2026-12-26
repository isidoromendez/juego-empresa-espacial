/**
 * El combustible como bien físico (docs/arquitectura-activos.md, 1.1 y 3). Los productores tienen una reserva natural
 * finita y un ritmo máximo; las estaciones les compran y los equipos les compran a las estaciones. El precio sube cuando
 * baja el stock, sin que nadie lo fije a mano. Nada se crea de la nada salvo la reserva original; a la naturaleza no se le
 * paga. Todo puro.
 */
import type { Serie, Unidad } from './tipos.js';

/**
 * Precio base por kg con el tanque lleno (créditos). El combustible lunar cuesta más: hubo que llevarlo o sacarlo del hielo.
 * Valores de partida (se recalibran jugando, con el tablero económico): un viaje Tierra–Luna de un remolcador usado gasta unos
 * 28.000 kg, así que el combustible de un tramo cuesta unos 10.000 a 30.000 créditos frente a pedidos de 45.000 o más.
 */
export const PRECIO_BASE_DE_COMBUSTIBLE: Readonly<Record<'tierra' | 'luna', number>> = { tierra: 0.25, luna: 0.8 };
/** Cuánto sube el precio cuando el stock se agota: con el tanque vacío vale (1 + este factor) veces el base. */
export const FACTOR_DE_ESCASEZ = 3;
/** Margen de la estación sobre lo que le costó el combustible. */
export const MARGEN_DE_ESTACION = 0.25;
export const MS_POR_DIA = 86_400_000;

/** Precio por kg según cuánto stock queda: lleno = base; vacío = base × (1 + escasez). Crece suave al principio y fuerte al final. */
export function precioPorKg(args: { readonly stockKg: number; readonly capacidadKg: number; readonly precioBase: number }): number {
  const lleno = args.capacidadKg <= 0 ? 0 : Math.min(1, Math.max(0, args.stockKg / args.capacidadKg));
  const faltante = 1 - lleno;
  return Math.round(args.precioBase * (1 + FACTOR_DE_ESCASEZ * faltante * faltante) * 100) / 100;
}

/** Cuánto cuesta cargar `kg` en una estación hoy (sin impuesto): el precio por kg al stock actual. */
export function cotizarCarga(args: { readonly stockKg: number; readonly capacidadKg: number; readonly precioBase: number; readonly kg: number }): { readonly precioPorKg: number; readonly total: number; readonly alcanza: boolean } {
  const p = precioPorKg(args);
  return { precioPorKg: p, total: Math.round(p * args.kg), alcanza: args.kg <= args.stockKg };
}

/** Lo que produce un productor entre su último corte y `ahoraMs`: limitado por el ritmo, la reserva y el lugar libre en su tanque. */
export function producido(args: { readonly serie: Serie; readonly unidad: Unidad; readonly ahoraMs: number }): number {
  const ritmo = args.serie.ritmoDeProduccionKgPorDia ?? 0;
  const desde = args.unidad.produccionAlMs ?? args.ahoraMs;
  // Con escasez, el ritmo baja solo mientras dura: se cuenta cada tramo con su propio ritmo.
  const corte = Math.min(args.ahoraMs, Math.max(desde, args.unidad.escasezHastaMs ?? 0));
  const tramoConEscasez = args.unidad.escasezHastaMs ? Math.max(0, corte - desde) / MS_POR_DIA : 0;
  const tramoNormal = Math.max(0, args.ahoraMs - desde) / MS_POR_DIA - tramoConEscasez;
  const dias = tramoNormal + tramoConEscasez * (1 - Math.min(1, Math.max(0, args.unidad.escasezPerdida ?? 0)));
  const libre = Math.max(0, args.serie.tanqueKg - args.unidad.combustibleKg);
  return Math.floor(Math.min(ritmo * dias, args.unidad.reservaKg ?? 0, libre));
}

/** Escasez de combustible (imprevisto): el productor pierde un tramo de su producción por un tiempo. Devuelve el ritmo reducido. */
export const ritmoConEscasez = (ritmoKgPorDia: number, perdida: number): number => Math.max(0, Math.floor(ritmoKgPorDia * (1 - Math.min(1, Math.max(0, perdida)))));
