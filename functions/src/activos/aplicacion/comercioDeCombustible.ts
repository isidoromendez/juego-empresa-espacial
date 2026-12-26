/**
 * El comercio del combustible (docs/arquitectura-activos.md, 1.1 y 3): la estación le compra al productor de su cuerpo y
 * los equipos le compran a la estación. Cada operación mueve combustible entre dos tanques y plata entre dos organizaciones
 * (precio al vendedor, impuesto al gobierno, los dos a cargo del comprador). Todo idempotente por el id de la operación.
 * No sabe de Firebase ni del motor: quien llama verifica que la nave esté en el lugar de la estación.
 */
import { type Transferencia, parteDeOrganizacion, ORGANIZACION_GOBIERNO } from '@light-delay/contrato';
import { PRECIO_BASE_DE_COMBUSTIBLE, MARGEN_DE_ESTACION, cotizarCarga, precioPorKg } from '@light-delay/activos';
import { planificarCompra } from '@light-delay/organizaciones';
import type { ProveedorDeActivos } from './proveedor.js';

export type PagarTransferencia = (t: Transferencia) => Promise<'aplicada' | 'rechazada' | 'incompleta'>;

export interface OperacionDeCombustible {
  readonly mundoId: string;
  /** Clave de idempotencia de toda la operación. */
  readonly id: string;
  readonly cuerpo: 'tierra' | 'luna';
  readonly kg: number;
  readonly enMs: number;
  readonly tasaDeImpuesto: number;
  /** Margen del vendedor sobre el precio base (la estación cobra un margen; el productor vende al precio base). */
  readonly margen?: number;
}

export type ResultadoDeCompra = { readonly estado: 'aplicado' | 'ya-estaba'; readonly kg: number; readonly total: number; readonly precioPorKg: number } | { readonly estado: 'sin-stock' | 'sin-lugar' | 'sin-fondos' | 'no-existe' };

/** Cuánto le cobra la estación hoy por kg: lo que le cuesta reponer más su margen, ajustado por su propio stock. */
export const precioDeEstacion = (args: { readonly cuerpo: 'tierra' | 'luna'; readonly stockKg: number; readonly capacidadKg: number }): number =>
  Math.round(precioPorKg({ ...args, precioBase: PRECIO_BASE_DE_COMBUSTIBLE[args.cuerpo] * (1 + MARGEN_DE_ESTACION) }) * 100) / 100;

/** Un equipo (u otra organización) le compra `kg` a una estación: combustible de su tanque al de la nave, plata de quien compra a la estación. */
export async function comprarEnEstacion(
  p: ProveedorDeActivos,
  pagar: PagarTransferencia,
  o: OperacionDeCombustible & { readonly estacionUnidadId: string; readonly estacionOrganizacionId: string; readonly naveUnidadId: string; readonly compradorOrganizacionId: string },
): Promise<ResultadoDeCompra> {
  const estacion = await p.unidad(o.mundoId, o.estacionUnidadId);
  const serie = estacion ? (await p.series(o.mundoId)).find((s) => s.id === estacion.serieId) : undefined;
  if (!estacion || !serie) return { estado: 'no-existe' };
  const nave = await p.unidad(o.mundoId, o.naveUnidadId);
  const serieNave = nave ? (await p.series(o.mundoId)).find((s) => s.id === nave.serieId) : undefined;
  if (!nave || !serieNave) return { estado: 'no-existe' };
  if (estacion.combustibleKg < o.kg) return { estado: 'sin-stock' };
  if (nave.combustibleKg + o.kg > serieNave.tanqueKg) return { estado: 'sin-lugar' };
  const cot = cotizarCarga({ stockKg: estacion.combustibleKg, capacidadKg: serie.tanqueKg, precioBase: PRECIO_BASE_DE_COMBUSTIBLE[o.cuerpo] * (1 + (o.margen ?? MARGEN_DE_ESTACION)), kg: o.kg });
  // 1) La plata primero: si no hay fondos, no se mueve ni un kg.
  for (const t of planificarCompra({ id: o.id, comprador: parteDeOrganizacion(o.compradorOrganizacionId), vendedor: parteDeOrganizacion(o.estacionOrganizacionId), gobierno: parteDeOrganizacion(ORGANIZACION_GOBIERNO), precio: cot.total, tasa: o.tasaDeImpuesto, concepto: 'compra', enMs: o.enMs, nota: `${o.kg} kg de combustible` })) {
    const r = await pagar(t);
    if (r === 'rechazada') return { estado: 'sin-fondos' };
    if (r === 'incompleta') throw new Error('La transferencia quedó incompleta: reintentar con el mismo id.');
  }
  // 2) El combustible (ya se verificó que hay y que cabe).
  const v = await p.trasvasar(o.mundoId, { id: o.id, desdeUnidadId: o.estacionUnidadId, haciaUnidadId: o.naveUnidadId, kg: o.kg });
  if (v === 'sin-lugar' || v === 'sin-combustible') return { estado: v === 'sin-lugar' ? 'sin-lugar' : 'sin-stock' };
  if (v === 'no-existe') return { estado: 'no-existe' };
  return { estado: v, kg: o.kg, total: cot.total, precioPorKg: cot.precioPorKg };
}

export interface OrganizacionParaCombustible {
  readonly id: string;
  readonly funcion: string;
  readonly cuerpo?: 'tierra' | 'luna' | undefined;
  readonly caja: number;
}

/**
 * Carga de una nave parada en un sitio (la orden del miembro): la estación de ese lugar se repone del productor si le hace
 * falta (con su propia plata, hasta donde alcance) y le vende a la nave. Devuelve el resultado de la venta a la nave.
 */
export async function cargarEnSitio(
  p: ProveedorDeActivos,
  pagar: PagarTransferencia,
  o: { readonly mundoId: string; readonly id: string; readonly sitio: 'tierra' | 'luna'; readonly naveUnidadId: string; readonly kg: number; readonly empresaId: string; readonly enMs: number; readonly tasaDeImpuesto: number; readonly organizaciones: readonly OrganizacionParaCombustible[] },
): Promise<ResultadoDeCompra> {
  const estacionOrg = o.organizaciones.find((x) => x.funcion === 'estacion-de-carga' && x.cuerpo === o.sitio);
  const productorOrg = o.organizaciones.find((x) => x.funcion === 'productor-de-combustible' && x.cuerpo === o.sitio);
  const estacion = estacionOrg ? (await p.unidadesDe(o.mundoId, estacionOrg.id))[0] : undefined;
  const productor = productorOrg ? (await p.unidadesDe(o.mundoId, productorOrg.id))[0] : undefined;
  if (!estacionOrg || !estacion) return { estado: 'no-existe' };
  if (productorOrg && productor) {
    await p.producirHasta(o.mundoId, productor.id, o.enMs);
    const serieEstacion = (await p.series(o.mundoId)).find((s) => s.id === estacion.serieId);
    const actual = (await p.unidad(o.mundoId, estacion.id))!;
    const prod = (await p.unidad(o.mundoId, productor.id))!;
    const serieProd = (await p.series(o.mundoId)).find((s) => s.id === prod.serieId);
    if (serieEstacion && serieProd && actual.combustibleKg < o.kg) {
      const precioProd = precioPorKg({ stockKg: prod.combustibleKg, capacidadKg: serieProd.tanqueKg, precioBase: PRECIO_BASE_DE_COMBUSTIBLE[o.sitio] });
      const costoPorKg = precioProd * (1 + o.tasaDeImpuesto);
      const quePuedePagar = Math.floor((estacionOrg.caja * 0.95) / Math.max(0.01, costoPorKg));
      const kg = Math.floor(Math.min(serieEstacion.tanqueKg - actual.combustibleKg, prod.combustibleKg, quePuedePagar));
      if (kg > 0) {
        await comprarEnEstacion(p, pagar, { mundoId: o.mundoId, id: `rep:${o.id}`, cuerpo: o.sitio, kg, enMs: o.enMs, tasaDeImpuesto: o.tasaDeImpuesto, margen: 0, estacionUnidadId: prod.id, estacionOrganizacionId: productorOrg.id, naveUnidadId: estacion.id, compradorOrganizacionId: estacionOrg.id });
      }
    }
  }
  return comprarEnEstacion(p, pagar, { mundoId: o.mundoId, id: o.id, cuerpo: o.sitio, kg: o.kg, enMs: o.enMs, tasaDeImpuesto: o.tasaDeImpuesto, estacionUnidadId: estacion.id, estacionOrganizacionId: estacionOrg.id, naveUnidadId: o.naveUnidadId, compradorOrganizacionId: o.empresaId });
}
