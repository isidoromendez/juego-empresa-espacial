/** Un miembro pide cargar combustible a una nave de la empresa (ver `cargarCombustibleDespierto`). */
import type { OperacionDeActivo } from '@light-delay/contrato';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import type { Nucleo } from './nucleo.js';
import { type ResultadoDeDecision, puedeActuarEn } from './operaciones.js';
import { sitioDeActivo } from './rutas.js';

/**
 * Un miembro pide cargar combustible a una nave que está parada en la Tierra o en la Luna (en la estación de ese lugar). El
 * motor valida que sea de la empresa y que cargue lo que cabe; cuánto cargar lo decide el miembro (el necesario y no de más:
 * más combustible es más masa que mover). El precio y el pago los resuelve la estación, por la capa de entrada.
 */
export function cargarCombustibleDespierto(nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, kg: number, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId) return no('Esa nave no es de la empresa.');
  const sitio = sitioDeActivo(nave);
  if (!sitio) return no('La nave no está parada en una estación: no se puede cargar en viaje.');
  if (!nave.fisica || !nave.unidadId) return no('Esa nave no tiene tanque.');
  const cantidad = Math.floor(kg);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return no('Hay que pedir una cantidad de combustible mayor que cero.');
  const pendiente = (nucleo.mundo.operacionesDeActivosPendientes ?? []).filter((o) => o.tipo === 'cargar' && o.unidadId === nave.unidadId).reduce((s, o) => s + o.kg, 0);
  const lugar = nave.fisica.tanqueKg - nave.fisica.combustibleKg - pendiente;
  if (cantidad > lugar) return no(`En el tanque entran ${Math.max(0, Math.floor(lugar))} kg más: pediste ${cantidad}.`);
  const op: OperacionDeActivo = { tipo: 'cargar', id: `cargar:${activoId}:${ahoraMs}:${cantidad}`, unidadId: nave.unidadId, kg: cantidad, empresaId, sitio, enMs: ahoraMs };
  return { nucleo: { ...nucleo, mundo: encolarOperacionesDeActivos(nucleo.mundo, [op]) }, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que: 'cargo-combustible', activoId, prioridad: 'informativo' } }], aplicada: true };
}
