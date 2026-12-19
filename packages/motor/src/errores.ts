/**
 * Errores claros de un miembro (**propuesta**, docs/decisiones.md, "Posturas, historial y lectura"). Isidoro
 * aprobó (18/12/2026) solo dos casos, y que sirvan para cualquier miembro y cualquier rubro:
 * 1. **Compromiso roto**: un miembro aceptó algo por su cuenta y lo que dependía de él se rompió.
 * 2. **Instrucción expresa incumplida**: el dueño le dio una instrucción dicha (queda en su memoria como criterio)
 *    y el miembro hizo lo contrario.
 * No cuentan como error las averías, las tormentas ni las decisiones del dueño que salen mal: eso es azar o
 * responsabilidad del dueño (si hay duda de quién fue, es `dudoso`).
 * Nada acá nombra un puesto: el hecho se le anota a quien decidió, y cuánto le pesa lo definen sus rasgos
 * (`pesoDelHecho`: al cauteloso le pesa más). Hoy el motor no tiene ningún camino que dispare el caso 1 (una vez
 * aceptado, el viaje siempre llega); queda listo para cuando la economía agregue costos y pérdidas.
 * Funciones puras.
 */
import { type Criterios, criteriosDe } from './gerencia.js';
import { memoriaDe } from '@light-delay/personas';
import type { DatosMundo, Pedido } from './nucleo.js';

import { registrarHecho } from './resultados.js';

export interface ErrorClaro {
  readonly enMs: number;
  readonly area: string;
  readonly sujeto?: string | undefined;
}

/** Anota un error claro a quien decidió. En la primera sesión (inducción) nadie decide por su cuenta: no anota nada. */
export function anotarErrorClaro(mundo: DatosMundo, personaId: string, error: ErrorClaro): DatosMundo {
  if (mundo.fase === 'induccion') return mundo;
  return registrarHecho(mundo, personaId, { enMs: error.enMs, clase: 'error', area: error.area, sujeto: error.sujeto });
}

/** ¿Aceptar este pago contradice lo que el dueño le dijo expresamente? (Solo mira los criterios dados por el dueño.) */
export function contradiceAlDueno(criterios: Criterios, pago: number): boolean {
  if (criterios.autonomia === 'consulta-siempre') return true;
  if (criterios.autonomia === 'decide-solo') return false;
  return criterios.pagoMaximoSinConsultar !== undefined && pago > criterios.pagoMaximoSinConsultar;
}

/**
 * Red de seguridad: después de que un miembro aceptó un pedido por su cuenta, comprueba que no se haya saltado una
 * instrucción expresa del dueño; si lo hizo, es un error suyo. Hoy `decidirSobrePedido` ya respeta las
 * instrucciones, así que no debería saltar nunca: protege a cualquier miembro nuevo o postura nueva.
 */
export function verificarAceptacion(mundo: DatosMundo, personaId: string, pedido: Pick<Pedido, 'pago' | 'clienteId'>, ahoraMs: number): DatosMundo {
  const criterios = criteriosDe(memoriaDe(mundo, personaId), ahoraMs);
  return contradiceAlDueno(criterios, pedido.pago) ? anotarErrorClaro(mundo, personaId, { enMs: ahoraMs, area: 'pedidos', sujeto: pedido.clienteId }) : mundo;
}

/**
 * Compromiso roto: un pedido que aceptó un miembro por su cuenta no se pudo cumplir por algo que dependía de él.
 * Si lo decidió el dueño (o nadie), no es error de ningún miembro. Hay que llamarla una sola vez, al cerrar el pedido
 * como fallido (todavía no hay evento que lo haga: la economía lo va a necesitar).
 */
export function anotarCompromisoRoto(mundo: DatosMundo, pedido: Pick<Pedido, 'decididoPor' | 'clienteId'>, ahoraMs: number): DatosMundo {
  return pedido.decididoPor ? anotarErrorClaro(mundo, pedido.decididoPor, { enMs: ahoraMs, area: 'pedidos', sujeto: pedido.clienteId }) : mundo;
}
