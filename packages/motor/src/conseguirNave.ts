/**
 * Conseguir una nave (comprarla o alquilarla). El motor no negocia ni cobra: valida que la oferta exista y deja la operación
 * pendiente; la capa de entrada la lleva al proveedor de activos y al de organizaciones (docs/arquitectura-activos.md, 1.1 y 1.3).
 */
import { MAX_CLAUSULAS_POR_ACUERDO, MAX_LARGO_DE_CLAUSULA, type OperacionDeActivo } from '@light-delay/contrato';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import type { Nucleo } from './nucleo.js';
import { type ResultadoDeDecision, puedeActuarEn } from './operaciones.js';

export function conseguirNaveDespierto(nucleo: Nucleo, empresaId: string, personaId: string, unidadId: string, modo: string, clausulas: readonly string[], ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  if (modo !== 'comprar' && modo !== 'alquilar') return no('El modo tiene que ser "comprar" o "alquilar".');
  const oferta = (nucleo.mundo.ofertasDeNaves ?? []).find((o) => o.unidadId === unidadId);
  if (!oferta) return no('Esa nave no está entre las ofertas.');
  if (modo === 'alquilar' && !oferta.alquilerMensual) return no('Esa nave no se alquila.');
  const id = `adquirir:${empresaId}:${unidadId}:${modo}`;
  if ((nucleo.mundo.operacionesDeActivosPendientes ?? []).some((o) => o.tipo === 'adquirir' && o.unidadId === unidadId)) return no('Ya hay un trato en marcha por esa nave.');
  const op: OperacionDeActivo = { tipo: 'adquirir', id, unidadId, empresaId, modo, clausulas: clausulas.slice(0, MAX_CLAUSULAS_POR_ACUERDO).map((c) => c.slice(0, MAX_LARGO_DE_CLAUSULA)), enMs: ahoraMs };
  return { nucleo: { ...nucleo, mundo: encolarOperacionesDeActivos(nucleo.mundo, [op]) }, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que: modo === 'comprar' ? 'compro-una-nave' : 'alquilo-una-nave', unidadId, prioridad: 'informativo' } }], aplicada: true };
}
