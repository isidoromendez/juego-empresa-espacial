/**
 * Comprar o alquilar una nave (docs/arquitectura-activos.md, 1.1 y 1.3): la empresa nace sin nave y la primera decisión del
 * equipo es conseguirla. Compra: la paga con impuesto y la nave pasa a ser suya. Alquiler: la nave sigue siendo del arrendador,
 * se la usa a cambio de un alquiler mensual (que el motor cobra mes a mes). Las dos cosas quedan registradas como acuerdo.
 * Todo idempotente por el id de la operación. No sabe de Firebase ni del motor.
 */
import { type Acuerdo, MAX_CLAUSULAS_POR_ACUERDO, MAX_LARGO_DE_CLAUSULA, ORGANIZACION_GOBIERNO, TASA_MENSUAL_DE_ALQUILER, parteDeOrganizacion } from '@light-delay/contrato';
import { valorDeUnidad } from '@light-delay/activos';
import { planificarCompra } from '@light-delay/organizaciones';
import type { PagarTransferencia } from './comercioDeCombustible.js';
import type { ProveedorDeActivos } from './proveedor.js';

export type ResultadoDeAdquisicion = 'aplicado' | 'ya-estaba' | 'sin-fondos' | 'no-disponible' | 'no-existe';

export interface OrganizacionParaAdquirir {
  readonly id: string;
  readonly funcion: string;
}

/** Precio de una unidad y alquiler mensual que cobraría su dueña (el arrendador). */
export const precioYAlquiler = (valor: number): { readonly precio: number; readonly alquilerMensual: number } => ({ precio: valor, alquilerMensual: Math.round((valor * TASA_MENSUAL_DE_ALQUILER) / 100) * 100 });

export async function adquirirNave(
  p: ProveedorDeActivos,
  pagar: PagarTransferencia,
  guardarAcuerdo: (a: Acuerdo) => Promise<boolean>,
  o: { readonly mundoId: string; readonly id: string; readonly unidadId: string; readonly empresaId: string; readonly modo: 'comprar' | 'alquilar'; readonly clausulas: readonly string[]; readonly enMs: number; readonly tasaDeImpuesto: number; readonly organizaciones: readonly OrganizacionParaAdquirir[] },
): Promise<ResultadoDeAdquisicion> {
  const unidad = await p.unidad(o.mundoId, o.unidadId);
  const serie = unidad ? (await p.series(o.mundoId)).find((s) => s.id === unidad.serieId) : undefined;
  if (!unidad || !serie) return 'no-existe';
  if (unidad.duenoId === o.empresaId || unidad.usuarioId === o.empresaId) return 'ya-estaba';
  const vendedor = o.organizaciones.find((x) => x.id === unidad.duenoId);
  const puedeVender = vendedor && (vendedor.funcion === 'astillero' || vendedor.funcion === 'arrendador');
  if (!puedeVender || !serie.capacidades.includes('propulsion') || unidad.usuarioId) return 'no-disponible';
  if (o.modo === 'alquilar' && vendedor.funcion !== 'arrendador') return 'no-disponible';
  const clausulas = o.clausulas.slice(0, MAX_CLAUSULAS_POR_ACUERDO).map((c) => c.slice(0, MAX_LARGO_DE_CLAUSULA));
  const { precio, alquilerMensual } = precioYAlquiler(valorDeUnidad(serie, unidad));
  if (o.modo === 'comprar') {
    const ts = planificarCompra({ id: `adq:${o.id}`, comprador: parteDeOrganizacion(o.empresaId), vendedor: parteDeOrganizacion(unidad.duenoId), gobierno: parteDeOrganizacion(ORGANIZACION_GOBIERNO), precio, tasa: o.tasaDeImpuesto, concepto: 'compra', enMs: o.enMs, nota: `Compra de ${serie.nombre}` });
    for (const t of ts) {
      const r = await pagar(t);
      if (r === 'rechazada') return 'sin-fondos';
      if (r === 'incompleta') throw new Error('La transferencia quedó incompleta: reintentar con el mismo id.');
    }
    await p.traspasar(o.mundoId, unidad.id, o.empresaId, o.enMs, `Comprada por ${o.empresaId}.`);
    await guardarAcuerdo({ id: `acu:${o.id}`, tipo: 'compra-de-activo', estado: 'cumplido', empresaId: o.empresaId, contraparteId: unidad.duenoId, monto: precio, impuesto: ts.find((t) => t.concepto === 'impuesto')?.monto ?? 0, unidadId: unidad.id, creadoMs: o.enMs, clausulas });
    return 'aplicado';
  }
  await guardarAcuerdo({ id: `acu:${o.id}`, tipo: 'alquiler-de-activo', estado: 'vigente', empresaId: o.empresaId, contraparteId: unidad.duenoId, monto: 0, impuesto: 0, mensual: alquilerMensual, unidadId: unidad.id, creadoMs: o.enMs, clausulas });
  await p.usar(o.mundoId, unidad.id, o.empresaId, o.enMs, `Alquilada por ${o.empresaId}.`);
  return 'aplicado';
}
