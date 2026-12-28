/**
 * El combustible de las naves en el motor (docs/arquitectura-activos.md, 1.1): el motor calcula cuánto hace falta, valida y deja
 * la orden de quemar o de cargar en el mundo; el proveedor de activos (por la capa de entrada) mueve el combustible de verdad.
 * Todo puro.
 */
import { MAX_OPERACIONES_DE_ACTIVOS_PENDIENTES, type OperacionDeActivo } from '@light-delay/contrato';
import type { Sitio } from './lugares.js';
import type { Activo, DatosMundo, Pedido } from './nucleo.js';
import { type SalidaCalculada, calcularSalida } from './vuelo.js';

/** Suma operaciones de activos a las pendientes del mundo; si hay de más, se descartan las más viejas. */
export function encolarOperacionesDeActivos(mundo: DatosMundo, ops: readonly OperacionDeActivo[]): DatosMundo {
  if (ops.length === 0) return mundo;
  return { ...mundo, operacionesDeActivosPendientes: [...(mundo.operacionesDeActivosPendientes ?? []), ...ops].slice(-MAX_OPERACIONES_DE_ACTIVOS_PENDIENTES) };
}

/** Los sitios del juego son órbitas bajas: las naves no tocan suelo. */
export const puntoDelSitio = (s: Sitio) => ({ cuerpo: s, nivel: 'orbita' as const });

/** Cálculo de la salida de una nave con un pedido. Sin ficha física (el motor solo, en los tests) no se exige combustible. */
export function calculoDeSalidaDeNave(nave: Activo, origen: Sitio, destino: Sitio, cargaKg: number, salidaMs: number): SalidaCalculada | undefined {
  if (!nave.fisica) return undefined;
  return calcularSalida({ fisica: nave.fisica, origen: puntoDelSitio(origen), destino: puntoDelSitio(destino), salidaMs, cargaKg });
}

/** ¿Esa nave puede cumplir ese pedido con el combustible que tiene hoy? (sin ficha física: sí). */
export function alcanzaElCombustible(nave: Activo, p: Pedido, origen: Sitio, ahoraMs: number): boolean {
  return calculoDeSalidaDeNave(nave, origen, p.destino, p.kg, ahoraMs)?.factible ?? true;
}

/** La orden de quemar lo que gasta un vuelo (ausente si la nave no tiene unidad en el proveedor). */
export const quemadoDeVuelo = (nave: Activo, claveDelVuelo: string, kg: number, enMs: number): OperacionDeActivo | undefined =>
  nave.unidadId ? { tipo: 'quemar', id: `quemar:${claveDelVuelo}`, unidadId: nave.unidadId, kg, enMs } : undefined;

/**
 * Lo que le falta a una nave parada en la Luna para volver vacía a la Tierra, dicho con hechos (la calculadora de salidas):
 * undefined si le alcanza (o no tiene ficha física). El miembro decide qué hacer con el dato (por ejemplo, cargar lo que falta).
 */
export function faltanteParaVolver(nave: Activo, ahoraMs: number): { readonly necesarioKg: number; readonly abordoKg: number; readonly faltanteKg: number; readonly lugarEnTanqueKg: number; readonly texto: string } | undefined {
  const calculo = calculoDeSalidaDeNave(nave, 'luna', 'tierra', 0, ahoraMs);
  if (!calculo || calculo.factible || !nave.fisica) return undefined;
  const lugar = Math.max(0, Math.floor(nave.fisica.tanqueKg - nave.fisica.combustibleKg));
  const faltante = Math.ceil(calculo.faltanteKg);
  return {
    necesarioKg: calculo.combustibleNecesarioKg,
    abordoKg: Math.round(calculo.combustibleABordoKg),
    faltanteKg: faltante,
    lugarEnTanqueKg: lugar,
    texto: `Para volver vacía a la Tierra necesita ${calculo.combustibleNecesarioKg} kg de combustible y tiene ${Math.round(calculo.combustibleABordoKg)}: faltan ${faltante} kg (en el tanque entran ${lugar} kg más). Se puede cargar en la estación de la Luna.`,
  };
}
