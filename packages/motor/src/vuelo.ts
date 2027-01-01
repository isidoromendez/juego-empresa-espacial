/**
 * Modelo de vuelo único (docs/arquitectura-activos.md, 1.1): un trayecto va de un estado a otro y cada punta puede ser una
 * órbita o la superficie de un cuerpo; lo que cambia es el presupuesto de delta V. Qué puede hacer cada vehículo lo dicen sus
 * capacidades (una nave orbital no aterriza, una lanzadora sí). El motor es calculadora y ejecutor, no asesor: calcula lo que
 * se le pregunta y valida lo que se le ordena. Funciones puras.
 */
import { cargaMaximaParaDeltaV, propelenteParaDeltaV } from '@light-delay/comun';
import type { FisicaDeActivo } from '@light-delay/contrato';
import { planificarViajeALaLuna, planificarViajeALaTierra } from './trayectoria.js';

export type CuerpoDeVuelo = 'tierra' | 'luna';
export type Nivel = 'orbita' | 'superficie';
export interface PuntoDeVuelo {
  readonly cuerpo: CuerpoDeVuelo;
  readonly nivel: Nivel;
}

/** Delta V (m/s) de subir de la superficie a una órbita baja, con la pérdida de la atmósfera ya incluida (fija por cuerpo). Bajar cuesta lo mismo. */
export const DELTA_V_SUPERFICIE_ORBITA_MS: Readonly<Record<CuerpoDeVuelo, number>> = { tierra: 9_700, luna: 2_000 };
/** Cuánto tarda subir o bajar entre la superficie y la órbita. */
export const DURACION_SUBIDA_MS = 3_600_000;

export interface TramoDeVuelo {
  readonly nombre: 'subida' | 'transferencia' | 'bajada';
  readonly deltaVMs: number;
  readonly duracionMs: number;
}

export interface PresupuestoDeVuelo {
  readonly tramos: readonly TramoDeVuelo[];
  readonly deltaVTotalMs: number;
  readonly llegadaMs: number;
  /** Capacidades que exige el vuelo (aterrizar, si una punta es la superficie). */
  readonly exige: readonly 'aterrizar'[];
}

/** El presupuesto de delta V y tiempo de un vuelo que sale en `salidaMs`. Salir desalineado (en otro momento) cambia el delta V de la transferencia. */
export function presupuestoDeVuelo(origen: PuntoDeVuelo, destino: PuntoDeVuelo, salidaMs: number): PresupuestoDeVuelo {
  const tramos: TramoDeVuelo[] = [];
  let ahora = salidaMs;
  if (origen.nivel === 'superficie') {
    tramos.push({ nombre: 'subida', deltaVMs: DELTA_V_SUPERFICIE_ORBITA_MS[origen.cuerpo], duracionMs: DURACION_SUBIDA_MS });
    ahora += DURACION_SUBIDA_MS;
  }
  if (origen.cuerpo !== destino.cuerpo) {
    const t = origen.cuerpo === 'tierra' ? planificarViajeALaLuna({ salidaMs: ahora }) : planificarViajeALaTierra({ salidaMs: ahora });
    tramos.push({ nombre: 'transferencia', deltaVMs: Math.round((t.deltaVTliKmS + t.deltaVLoiKmS) * 1000), duracionMs: t.llegadaMs - ahora });
    ahora = t.llegadaMs;
  }
  if (destino.nivel === 'superficie') {
    tramos.push({ nombre: 'bajada', deltaVMs: DELTA_V_SUPERFICIE_ORBITA_MS[destino.cuerpo], duracionMs: DURACION_SUBIDA_MS });
    ahora += DURACION_SUBIDA_MS;
  }
  const exige = origen.nivel === 'superficie' || destino.nivel === 'superficie' ? (['aterrizar'] as const) : ([] as const);
  return { tramos, deltaVTotalMs: tramos.reduce((s, t) => s + t.deltaVMs, 0), llegadaMs: ahora, exige };
}

export interface SalidaCalculada {
  readonly factible: boolean;
  /** Por qué no, en palabras de quien lo lee (vacío si es factible). */
  readonly motivo: string;
  readonly deltaVMs: number;
  readonly combustibleNecesarioKg: number;
  readonly combustibleABordoKg: number;
  /** Cuánto falta cargar para poder salir (0 si alcanza). */
  readonly faltanteKg: number;
  readonly llegadaMs: number;
  readonly salidaMs: number;
  readonly tramos: readonly TramoDeVuelo[];
  /** Carga máxima que podría llevar en este vuelo con el tanque lleno. */
  readonly cargaMaximaKg: number;
}

/** Calculadora de salidas: cuánto costaría salir en `salidaMs` con esa nave y esa carga, y si se puede. No decide: responde. */
export function calcularSalida(args: { readonly fisica: FisicaDeActivo; readonly origen: PuntoDeVuelo; readonly destino: PuntoDeVuelo; readonly salidaMs: number; readonly cargaKg: number }): SalidaCalculada {
  const { fisica: f } = args;
  const p = presupuestoDeVuelo(args.origen, args.destino, args.salidaMs);
  const necesario = Math.ceil(propelenteParaDeltaV({ ispS: f.ispS, masaSecaYCargaKg: f.masaSecaKg + args.cargaKg + (f.repuestosKg ?? 0), deltaVMs: p.deltaVTotalMs }));
  const cargaMaximaKg = Math.floor(cargaMaximaParaDeltaV({ ispS: f.ispS, masaSecaKg: f.masaSecaKg + (f.repuestosKg ?? 0), propelenteKg: f.tanqueKg, bodegaKg: f.bodegaKg, deltaVMs: p.deltaVTotalMs }));
  const faltante = Math.max(0, necesario - f.combustibleKg);
  let motivo = '';
  if (!f.capacidades.includes('propulsion')) motivo = 'Este vehículo no tiene propulsión.';
  else if (p.exige.some((c) => !f.capacidades.includes(c))) motivo = 'Este vehículo no puede subir ni bajar de una superficie: le falta la capacidad de aterrizar.';
  else if (args.cargaKg + (f.repuestosKg ?? 0) > f.bodegaKg) motivo = `La carga (${args.cargaKg} kg${f.repuestosKg ? `, más ${f.repuestosKg} kg de repuestos` : ''}) no entra en la bodega (${f.bodegaKg} kg).`;
  else if (necesario > f.tanqueKg) motivo = `Hacen falta ${necesario} kg de combustible y el tanque admite ${f.tanqueKg} kg: con esa carga no llega.`;
  else if (faltante > 0) motivo = `Hacen falta ${necesario} kg de combustible y hay ${f.combustibleKg} kg a bordo: faltan ${faltante} kg.`;
  return { factible: motivo === '', motivo, deltaVMs: p.deltaVTotalMs, combustibleNecesarioKg: necesario, combustibleABordoKg: f.combustibleKg, faltanteKg: faltante, llegadaMs: p.llegadaMs, salidaMs: args.salidaMs, tramos: p.tramos, cargaMaximaKg };
}

/** El momento más barato (menor delta V) para salir entre `desdeMs` y `hastaMs`, probando cada `pasoMs`. */
export function mejorSalida(args: { readonly fisica: FisicaDeActivo; readonly origen: PuntoDeVuelo; readonly destino: PuntoDeVuelo; readonly desdeMs: number; readonly hastaMs: number; readonly cargaKg: number; readonly pasoMs?: number }): SalidaCalculada {
  const paso = Math.max(3_600_000, args.pasoMs ?? 6 * 3_600_000);
  let mejor: SalidaCalculada | undefined;
  for (let t = args.desdeMs; t <= args.hastaMs; t += paso) {
    const c = calcularSalida({ ...args, salidaMs: t });
    if (!mejor || c.combustibleNecesarioKg < mejor.combustibleNecesarioKg) mejor = c;
  }
  return mejor ?? calcularSalida({ ...args, salidaMs: args.desdeMs });
}
