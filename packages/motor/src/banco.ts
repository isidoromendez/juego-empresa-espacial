/**
 * Hablar con el banco (docs/arquitectura-activos.md, 1.3). El motor valida lo que puede ver (que sea de la empresa, que el monto
 * y la tasa tengan sentido y que no pase del techo de seis meses de gasto) y deja la operación pendiente: el banco decide y
 * calcula la deuda y los atrasos; la capa de entrada la lleva.
 */
import { MAX_CLAUSULAS_POR_ACUERDO, MAX_LARGO_DE_CLAUSULA, MAX_MESES_DE_GASTO_EN_DEUDA, MAX_TASA_MENSUAL_DE_PRESTAMO, type OperacionDeActivo } from '@light-delay/contrato';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import { gastoMensual } from './economia.js';
import type { Nucleo } from './nucleo.js';
import { type ResultadoDeDecision, puedeActuarEn } from './operaciones.js';

const deudaDe = (nucleo: Nucleo, empresaId: string): number => (nucleo.mundo.prestamos ?? []).filter((p) => p.empresaId === empresaId).reduce((s, p) => s + p.capital, 0);

export function pedirPrestamoDespierto(nucleo: Nucleo, empresaId: string, personaId: string, monto: number, tasaMensual: number, clausulas: readonly string[], ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const empresa = nucleo.mundo.empresas[empresaId];
  const cantidad = Math.floor(monto);
  if (!empresa || !Number.isFinite(cantidad) || cantidad <= 0) return no('Hay que pedir un monto mayor que cero.');
  if (!(tasaMensual >= 0) || tasaMensual > MAX_TASA_MENSUAL_DE_PRESTAMO) return no(`La tasa mensual no puede pasar de ${MAX_TASA_MENSUAL_DE_PRESTAMO * 100} %.`);
  const gasto = gastoMensual(empresa.finanzas);
  const techo = MAX_MESES_DE_GASTO_EN_DEUDA * gasto;
  if (deudaDe(nucleo, empresaId) + cantidad > techo) return no(`El banco no presta tanto: la deuda total no puede pasar de ${MAX_MESES_DE_GASTO_EN_DEUDA} meses de gasto (${Math.round(techo)} créditos).`);
  const id = `prestamo:${empresaId}:${ahoraMs}:${cantidad}`;
  if ((nucleo.mundo.operacionesDeActivosPendientes ?? []).some((o) => o.tipo === 'pedir-prestamo' && o.id === id)) return no('Ese pedido ya está en marcha.');
  const op: OperacionDeActivo = { tipo: 'pedir-prestamo', id, empresaId, monto: cantidad, tasaMensual, clausulas: clausulas.slice(0, MAX_CLAUSULAS_POR_ACUERDO).map((c) => c.slice(0, MAX_LARGO_DE_CLAUSULA)), gastoMensual: gasto, enMs: ahoraMs };
  return { nucleo: { ...nucleo, mundo: encolarOperacionesDeActivos(nucleo.mundo, [op]) }, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que: 'pidio-un-prestamo', monto: cantidad, prioridad: 'informativo' } }], aplicada: true };
}

export function pagarPrestamoDespierto(nucleo: Nucleo, empresaId: string, personaId: string, acuerdoId: string, monto: number, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const prestamo = (nucleo.mundo.prestamos ?? []).find((p) => p.id === acuerdoId && p.empresaId === empresaId);
  if (!prestamo) return no('Esa deuda no existe.');
  const cantidad = Math.min(Math.floor(monto), prestamo.capital);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return no('Hay que pagar un monto mayor que cero.');
  const caja = nucleo.mundo.empresas[empresaId]?.finanzas.caja ?? 0;
  if (caja < cantidad) return no('La caja no alcanza para ese pago.');
  const op: OperacionDeActivo = { tipo: 'pagar-prestamo', id: `pago:${acuerdoId}:${ahoraMs}:${cantidad}`, empresaId, acuerdoId, monto: cantidad, enMs: ahoraMs };
  return { nucleo: { ...nucleo, mundo: encolarOperacionesDeActivos(nucleo.mundo, [op]) }, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que: 'pago-un-prestamo', monto: cantidad, prioridad: 'informativo' } }], aplicada: true };
}
