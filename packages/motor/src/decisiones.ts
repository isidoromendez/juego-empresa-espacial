/**
 * Decisiones con plazo, costo y riesgo (etapa 6.4). Un suceso en viaje (avería, tormenta) abre una
 * decisión con dos opciones: una cara y segura, otra barata y arriesgada. El dueño tiene 6 horas;
 * si no responde, rige la opción por defecto (la barata). Si sale mal, el pedido cobra 15 % menos
 * por la entrega comprometida. Todos los números son propuestas.
 */
import { PODA_DE_DECISIONES_MS } from '@light-delay/contrato';
export { PODA_DE_DECISIONES_MS };
import type { Manejador } from './agenda.js';
import { siguiente } from '@light-delay/comun';
import { registrarMovimientos, tasaDelMundo } from './dinero.js';
import { type Movimiento, efectoEnCaja, pagoConImpuesto } from './economia.js';
import { ORGANIZACION_TALLER } from '@light-delay/contrato';
import type { Decision, DatosMundo, Nucleo, OpcionDeDecision } from './nucleo.js';

export type ClaseDeEvento = 'averia' | 'tormenta' | 'cliente';

export const DECISION_VENCE = 'decision-vence';
export const PLAZO_DE_DECISION_MS = 6 * 3_600_000;
export const RECORTE_POR_FALLA = 0.15;

export class DecisionInvalida extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'DecisionInvalida';
  }
}

export const decisionesDe = (m: DatosMundo): Readonly<Record<string, Decision>> => m.decisiones ?? {};


/** Saca las decisiones resueltas hace más de `PODA_DE_DECISIONES_MS`. Las abiertas quedan siempre. */
export function podarDecisiones(decisiones: Readonly<Record<string, Decision>>, ahoraMs: number): Readonly<Record<string, Decision>> {
  const quedan = Object.entries(decisiones).filter(([, d]) => d.estado === 'abierta' || d.venceMs + PODA_DE_DECISIONES_MS >= ahoraMs);
  return quedan.length === Object.keys(decisiones).length ? decisiones : Object.fromEntries(quedan);
}

interface Plantilla {
  readonly titulo: string;
  readonly texto: string;
  readonly opciones: readonly OpcionDeDecision[];
  readonly porDefecto: string;
}

export const PLANTILLAS: Readonly<Partial<Record<ClaseDeEvento, Plantilla>>> = {
  averia: {
    titulo: 'Falla en el control térmico',
    texto: 'Se puede reparar en vuelo con repuestos y horas extra, o seguir compensando a mano.',
    opciones: [
      { id: 'reparar', texto: 'Reparar en vuelo', costo: 4000, riesgo: 0.05 },
      { id: 'seguir', texto: 'Seguir compensando a mano', costo: 0, riesgo: 0.35 },
    ],
    porDefecto: 'seguir',
  },
  tormenta: {
    titulo: 'Tormenta solar en el camino',
    texto: 'Se puede blindar la nave y frenar la marcha, o mantener el rumbo y confiar en los sistemas.',
    opciones: [
      { id: 'blindar', texto: 'Blindar y reducir la marcha', costo: 6000, riesgo: 0.05 },
      { id: 'mantener', texto: 'Mantener el rumbo', costo: 0, riesgo: 0.3 },
    ],
    porDefecto: 'mantener',
  },
};

export interface ResultadoDecision {
  readonly mundo: DatosMundo;
  readonly azar: Nucleo['azar'];
  readonly movimientos: readonly Movimiento[];
  readonly salioMal: boolean;
  readonly texto: string;
}

/** Resuelve una decisión abierta: cobra el costo, sortea el riesgo y aplica la consecuencia. */
export function resolverEnMundo(mundo: DatosMundo, azar: Nucleo['azar'], decisionId: string, opcionId: string, porOmision: boolean): ResultadoDecision {
  const d = decisionesDe(mundo)[decisionId];
  if (!d) throw new DecisionInvalida('Esa decisión no existe.');
  if (d.estado !== 'abierta') throw new DecisionInvalida('Esa decisión ya se resolvió.');
  const o = d.opciones.find((x) => x.id === opcionId);
  if (!o) throw new DecisionInvalida('Esa opción no existe.');
  const empresa = mundo.empresas[d.empresaId];
  const pedido = mundo.pedidos?.[d.pedidoId];
  if (!empresa) throw new DecisionInvalida('La empresa ya no existe.');
  const sorteo = siguiente(azar);
  const salioMal = sorteo.valor < o.riesgo;
  const recorte = salioMal && pedido && pedido.estado === 'en-curso' ? Math.round((pedido.pago * RECORTE_POR_FALLA) / 100) * 100 : 0;
  const movimientos: readonly Movimiento[] = pagoConImpuesto('reparacion', o.costo, ORGANIZACION_TALLER, tasaDelMundo(mundo));
  const resuelta: Decision = { ...d, estado: 'resuelta', elegida: opcionId, porOmision, salioMal };
  const texto = salioMal
    ? `Salió mal con "${o.texto}"${recorte ? `: el cliente descuenta ${recorte} créditos por la entrega comprometida` : ''}.`
    : `Salió bien con "${o.texto}".`;
  const nuevo: DatosMundo = {
    ...mundo,
    decisiones: { ...decisionesDe(mundo), [decisionId]: resuelta },
    pedidos: pedido && recorte ? { ...(mundo.pedidos ?? {}), [pedido.id]: { ...pedido, pago: pedido.pago - recorte } } : (mundo.pedidos ?? {}),
    empresas: { ...mundo.empresas, [d.empresaId]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja + efectoEnCaja(movimientos) } } },
  };
  return {
    mundo: registrarMovimientos(nuevo, { empresaId: d.empresaId, idBase: `decision:${decisionId}`, enMs: mundo.decisiones?.[decisionId]?.venceMs ?? 0 }, movimientos),
    azar: sorteo.azar,
    movimientos,
    salioMal,
    texto,
  };
}

/** Comando del dueño: elige una opción antes del plazo. */
export function decidir(nucleo: Nucleo, decisionId: string, opcionId: string): { readonly nucleo: Nucleo; readonly resultado: ResultadoDecision } {
  const r = resolverEnMundo(nucleo.mundo, nucleo.azar, decisionId, opcionId, false);
  return { nucleo: { ...nucleo, mundo: r.mundo, azar: r.azar }, resultado: r };
}

/** Vence el plazo: rige la opción por defecto. Si ya se resolvió, no pasa nada. */
export const manejadorDecisionVence: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { decisionId } = evento.datos as { decisionId: string };
  const d = decisionesDe(mundo)[decisionId];
  if (!d || d.estado !== 'abierta') return { mundo, azar };
  const r = resolverEnMundo(mundo, azar, decisionId, d.porDefecto, true);
  const salidas = [
    ...(r.movimientos.length ? [{ tipo: 'movimientos', datos: { empresaId: d.empresaId, enMs: evento.en, movimientos: r.movimientos } }] : []),
    { tipo: 'decision-por-omision', datos: { empresaId: d.empresaId, decisionId, texto: r.texto } },
  ];
  return { mundo: r.mundo, azar: r.azar, salidas };
};
