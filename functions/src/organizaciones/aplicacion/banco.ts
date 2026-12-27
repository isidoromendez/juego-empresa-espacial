/**
 * El banco (docs/arquitectura-activos.md, 1.3): presta, cobra el interés y lleva la deuda y los atrasos. Las condiciones salen de
 * la charla con el empleado del banco, con un techo duro de deuda total. La deuda y los períodos de atraso los
 * calcula el banco; qué consecuencia tiene un atraso lo deciden las personas, no una regla. Todo es idempotente por id.
 */
import { type Acuerdo, MAX_CLAUSULAS_POR_ACUERDO, MAX_LARGO_DE_CLAUSULA, MAX_DEUDA_TOTAL_CON_EL_BANCO, MAX_PAGOS_RECORDADOS_POR_ACUERDO, MAX_TASA_MENSUAL_DE_PRESTAMO, MS_POR_PERIODO_DE_PRESTAMO, ORGANIZACION_BANCO, PRESTAMO_INICIAL, TASA_MENSUAL_DEL_PRESTAMO_INICIAL, parteDeOrganizacion } from '@light-delay/contrato';
import type { ProveedorDeOrganizaciones } from './proveedor.js';

export type ResultadoDelBanco = 'aplicado' | 'ya-estaba' | 'sobre-el-techo' | 'tasa-invalida' | 'sin-fondos' | 'no-existe' | 'monto-invalido';

const esDelBanco = (a: Acuerdo): boolean => a.tipo === 'prestamo' && a.contraparteId === ORGANIZACION_BANCO;

/** Cuánto debe hoy la empresa al banco (capital de los préstamos vigentes). */
export const deudaDe = (acuerdos: readonly Acuerdo[], empresaId: string): number => acuerdos.filter((a) => esDelBanco(a) && a.empresaId === empresaId && a.estado === 'vigente').reduce((s, a) => s + a.monto, 0);

/** El préstamo inicial queda registrado como acuerdo (la plata ya se movió con el reparto del mundo). */
export async function registrarPrestamoInicial(prov: ProveedorDeOrganizaciones, mundoId: string, empresaId: string, enMs: number): Promise<void> {
  if ((await prov.acuerdos(mundoId)).some((a) => a.id === `acu:prestamo-inicial:${empresaId}`)) return;
  await prov.crearAcuerdo(mundoId, { id: `acu:prestamo-inicial:${empresaId}`, tipo: 'prestamo', estado: 'vigente', empresaId, contraparteId: ORGANIZACION_BANCO, monto: PRESTAMO_INICIAL, impuesto: 0, tasaMensual: TASA_MENSUAL_DEL_PRESTAMO_INICIAL, cobradoHastaMs: enMs, mesesAtrasados: 0, creadoMs: enMs, clausulas: ['Préstamo inicial con las condiciones estándar del banco.'] });
}

/** Pedir un crédito: techo duro de deuda total (lo que ya debe más lo nuevo); tasa dentro del tope. */
export async function pedirPrestamo(prov: ProveedorDeOrganizaciones, o: { readonly mundoId: string; readonly id: string; readonly empresaId: string; readonly monto: number; readonly tasaMensual: number; readonly clausulas: readonly string[]; readonly gastoMensual: number; readonly enMs: number }): Promise<ResultadoDelBanco> {
  const acuerdoId = `acu:${o.id}`;
  if ((await prov.acuerdos(o.mundoId)).some((a) => a.id === acuerdoId)) return 'ya-estaba';
  const monto = Math.floor(o.monto);
  if (!Number.isFinite(monto) || monto <= 0) return 'monto-invalido';
  if (!(o.tasaMensual >= 0) || o.tasaMensual > MAX_TASA_MENSUAL_DE_PRESTAMO) return 'tasa-invalida';
  // Perilla del administrador: el banco no presta por debajo de su tasa vigente (si pidieron menos, se les cobra esa).
  const tasaMensual = Math.max(o.tasaMensual, (await prov.tasaMinimaDelBanco(o.mundoId)) ?? 0);
  const deuda = deudaDe(await prov.acuerdos(o.mundoId), o.empresaId);
  if (deuda + monto > MAX_DEUDA_TOTAL_CON_EL_BANCO) return 'sobre-el-techo';
  const r = await prov.aplicar(o.mundoId, { id: `pp:${o.id}`, de: parteDeOrganizacion(ORGANIZACION_BANCO), a: parteDeOrganizacion(o.empresaId), monto, concepto: 'prestamo', enMs: o.enMs, nota: 'Préstamo' });
  if (r === 'rechazada') return 'sin-fondos';
  if (r === 'incompleta') throw new Error('La transferencia quedó incompleta: reintentar con el mismo id.');
  await prov.crearAcuerdo(o.mundoId, { id: acuerdoId, tipo: 'prestamo', estado: 'vigente', empresaId: o.empresaId, contraparteId: ORGANIZACION_BANCO, monto, impuesto: 0, tasaMensual, cobradoHastaMs: o.enMs, mesesAtrasados: 0, creadoMs: o.enMs, clausulas: o.clausulas.slice(0, MAX_CLAUSULAS_POR_ACUERDO).map((c) => c.slice(0, MAX_LARGO_DE_CLAUSULA)) });
  return 'aplicado';
}

/** Devolver capital: baja la deuda lo que se paga (no más que la deuda ni más que la caja). Un mismo pago no se aplica dos veces. */
export async function pagarPrestamo(prov: ProveedorDeOrganizaciones, o: { readonly mundoId: string; readonly id: string; readonly empresaId: string; readonly acuerdoId: string; readonly monto: number; readonly enMs: number }): Promise<ResultadoDelBanco> {
  const a = (await prov.acuerdos(o.mundoId)).find((x) => x.id === o.acuerdoId);
  if (!a || !esDelBanco(a) || a.empresaId !== o.empresaId) return 'no-existe';
  if (a.pagos?.includes(o.id)) return 'ya-estaba';
  if (a.estado !== 'vigente') return 'no-existe';
  const monto = Math.min(Math.floor(o.monto), a.monto);
  if (!Number.isFinite(monto) || monto <= 0) return 'monto-invalido';
  if ((await prov.cajaDe(o.mundoId, o.empresaId)) < monto) return 'sin-fondos';
  const r = await prov.aplicar(o.mundoId, { id: `pago:${o.id}`, de: parteDeOrganizacion(o.empresaId), a: parteDeOrganizacion(ORGANIZACION_BANCO), monto, concepto: 'prestamo', enMs: o.enMs, nota: 'Pago de préstamo' });
  if (r === 'rechazada') return 'sin-fondos';
  if (r === 'incompleta') throw new Error('La transferencia quedó incompleta: reintentar con el mismo id.');
  const resto = a.monto - monto;
  await prov.actualizarAcuerdo(o.mundoId, { ...a, monto: resto, estado: resto === 0 ? 'cumplido' : 'vigente', pagos: [...(a.pagos ?? []), o.id].slice(-MAX_PAGOS_RECORDADOS_POR_ACUERDO) });
  return 'aplicado';
}

/** El banco cobra el interés de cada período que pasó. Si la empresa no tiene con qué, el período queda como atraso. */
export async function cobrarIntereses(prov: ProveedorDeOrganizaciones, mundoId: string, ahoraMs: number): Promise<void> {
  for (const a of await prov.acuerdos(mundoId)) {
    if (!esDelBanco(a) || a.estado !== 'vigente' || a.cobradoHastaMs === undefined) continue;
    const periodos = Math.floor((ahoraMs - a.cobradoHastaMs) / MS_POR_PERIODO_DE_PRESTAMO);
    if (periodos <= 0) continue;
    let atrasados = a.mesesAtrasados ?? 0;
    for (let i = 1; i <= periodos; i++) {
      const interes = Math.round(a.monto * (a.tasaMensual ?? 0));
      if (interes <= 0) continue;
      const n = Math.round((a.cobradoHastaMs - a.creadoMs) / MS_POR_PERIODO_DE_PRESTAMO) + i;
      if ((await prov.cajaDe(mundoId, a.empresaId)) < interes) {
        atrasados += 1;
        continue;
      }
      const r = await prov.aplicar(mundoId, { id: `interes:${a.id}:${n}`, de: parteDeOrganizacion(a.empresaId), a: parteDeOrganizacion(ORGANIZACION_BANCO), monto: interes, concepto: 'prestamo', enMs: a.cobradoHastaMs + i * MS_POR_PERIODO_DE_PRESTAMO, nota: 'Interés del préstamo' });
      if (r !== 'aplicada') atrasados += 1;
    }
    await prov.actualizarAcuerdo(mundoId, { ...a, cobradoHastaMs: a.cobradoHastaMs + periodos * MS_POR_PERIODO_DE_PRESTAMO, mesesAtrasados: atrasados });
  }
}
