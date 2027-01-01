/**
 * Lo que un miembro puede hacer con las fallas (docs/ideas.md, 19): reparar y llevar repuestos. Son órdenes que el motor valida y
 * cobra; cuándo y cómo se hacen lo decide quien las da.
 */
import { type Averia, ORGANIZACION_TALLER, PRECIO_DEL_REPUESTO_POR_KG, type OperacionDeActivo, impuestoDe } from '@light-delay/contrato';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import { registrarMovimientos, tasaDelMundo } from './dinero.js';
import { efectoEnCaja, pagoConImpuesto } from './economia.js';
import type { DatosMundo, Nucleo } from './nucleo.js';
import { puedeActuarEn, type ResultadoDeDecision } from './operaciones.js';
import { sitioDeActivo } from './rutas.js';

const pendientesDe = (m: DatosMundo, unidadId: string) => (m.operacionesDeActivosPendientes ?? []).filter((o) => 'unidadId' in o && o.unidadId === unidadId);

/** Cobra al taller y devuelve el mundo con la caja al día, o `null` si no alcanza. */
function pagarAlTaller(mundo: DatosMundo, empresaId: string, monto: number, idBase: string, enMs: number): DatosMundo | null {
  const empresa = mundo.empresas[empresaId];
  const tasa = tasaDelMundo(mundo);
  if (!empresa || empresa.finanzas.caja < monto + impuestoDe(monto, tasa)) return null;
  const movimientos = pagoConImpuesto('reparacion', monto, ORGANIZACION_TALLER, tasa);
  const pagado: DatosMundo = { ...mundo, empresas: { ...mundo.empresas, [empresaId]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja + efectoEnCaja(movimientos) } } } };
  return registrarMovimientos(pagado, { empresaId, idBase, enMs }, movimientos);
}

const hecho = (nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, que: string, mundo: DatosMundo): ResultadoDeDecision => ({
  nucleo: { ...nucleo, mundo },
  salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que, activoId, prioridad: 'informativo' } }],
  aplicada: true,
});

/**
 * Reparar una falla. Con repuestos a bordo se arregla donde esté, si es de las que se pueden; si no, solo parada en puerto,
 * donde el taller pone los repuestos y cobra.
 */
export function repararAveriaDespierto(nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, averiaId: string, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId || !nave.unidadId) return no('Esa nave no es de la empresa.');
  const pendientes = pendientesDe(nucleo.mundo, nave.unidadId);
  const averias: readonly Averia[] = (nave.fisica?.averias ?? []).filter((a) => !pendientes.some((o) => o.tipo === 'reparar' && o.averiaId === a.id));
  const averia = averias.find((a) => a.id === averiaId) ?? (averias.length === 1 && averiaId === '' ? averias[0] : undefined);
  if (!averia) return no('Esa nave no tiene esa falla.');
  const gastados = pendientes.reduce((s, o) => (o.tipo === 'reparar' ? s + o.repuestosKg : s), 0);
  const aBordo = (nave.fisica?.repuestosKg ?? 0) - gastados;
  const conLoPropio = averia.reparableABordo && aBordo >= averia.repuestosKg;
  const enPuerto = sitioDeActivo(nave) !== null;
  if (!conLoPropio && !enPuerto) return no(averia.reparableABordo ? `Para repararla a bordo hacen falta ${averia.repuestosKg} kg de repuestos y hay ${Math.max(0, aBordo)} kg.` : 'Esa falla no se puede reparar a bordo: hay que hacerlo en puerto.');
  const costo = conLoPropio ? 0 : averia.repuestosKg * PRECIO_DEL_REPUESTO_POR_KG;
  const pagado = costo ? pagarAlTaller(nucleo.mundo, empresaId, costo, `reparacion:${averia.id}`, ahoraMs) : nucleo.mundo;
  if (!pagado) return no(`La caja no alcanza para pagarle al taller (${costo} créditos más impuesto).`);
  const op: OperacionDeActivo = { tipo: 'reparar', id: `reparar:${averia.id}`, unidadId: nave.unidadId, averiaId: averia.id, repuestosKg: conLoPropio ? averia.repuestosKg : 0, enMs: ahoraMs };
  return hecho(nucleo, empresaId, personaId, activoId, 'reparo', encolarOperacionesDeActivos(pagado, [op]));
}

/** Subir repuestos a una nave parada en puerto: se le compran al taller y viajan como masa. */
export function cargarRepuestosDespierto(nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, kg: number, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId || !nave.unidadId || !nave.fisica) return no('Esa nave no es de la empresa.');
  if (sitioDeActivo(nave) === null) return no('La nave está en viaje: los repuestos se suben en puerto.');
  const cantidad = Math.floor(kg);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return no('Hay que pedir una cantidad de repuestos mayor que cero.');
  const pendiente = pendientesDe(nucleo.mundo, nave.unidadId).reduce((s, o) => (o.tipo === 'cargar-repuestos' ? s + o.kg : s), 0);
  const lugar = nave.fisica.bodegaKg - (nave.fisica.repuestosKg ?? 0) - pendiente;
  if (cantidad > lugar) return no(`En la bodega entran ${Math.max(0, Math.floor(lugar))} kg más: pediste ${cantidad}.`);
  const pagado = pagarAlTaller(nucleo.mundo, empresaId, cantidad * PRECIO_DEL_REPUESTO_POR_KG, `repuestos:${activoId}:${ahoraMs}`, ahoraMs);
  if (!pagado) return no('La caja no alcanza para esos repuestos.');
  const op: OperacionDeActivo = { tipo: 'cargar-repuestos', id: `repuestos:${activoId}:${ahoraMs}:${cantidad}`, unidadId: nave.unidadId, kg: cantidad, enMs: ahoraMs };
  return hecho(nucleo, empresaId, personaId, activoId, 'cargo-repuestos', encolarOperacionesDeActivos(pagado, [op]));
}
