import { impuestoDe } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { DecisionInvalida, PLAZO_DE_DECISION_MS, PODA_DE_DECISIONES_MS, decidir, decisionesDe, podarDecisiones } from './decisiones.js';
import type { Decision } from './nucleo.js';
import { avanzarMundo } from './mundo.js';
import { aceptarPedido, origenDe, pedidosDe } from './pedidos.js';
import { crearPartida } from './partida.js';
import type { Nucleo } from './nucleo.js';
import { sinGerente } from './pruebas.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const HORA = 3_600_000;

/** Avanza de a 6 horas hasta que haya un pedido abierto que salga de la Tierra (el sentido se sortea). */
function hastaUnPedidoDeIda(base: Nucleo): { n: Nucleo; t: number; id: string } {
  for (let t = base.avanzadoHasta + 6 * HORA; t < base.avanzadoHasta + 10 * 24 * HORA; t += 6 * HORA) {
    const n = avanzarMundo(base, t).nucleo;
    const p = Object.values(pedidosDe(n.mundo)).find((x) => x.estado === 'abierto' && origenDe(x) === 'tierra');
    if (p) return { n, t, id: p.id };
  }
  throw new Error('no llegó ningún pedido de ida');
}

/** Busca una semilla cuyo suceso sea una decisión y devuelve el mundo justo con la decisión abierta. */
function conDecisionAbierta(): { n: Nucleo; id: string; t: number } {
  for (let semilla = 1; semilla < 60; semilla++) {
    const base = sinGerente(crearPartida({ semilla, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA }));
    const { n, t, id } = hastaUnPedidoDeIda(base);
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto')!.id;
    const a = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    const evento = a.nucleo.agenda.find((e) => e.tipo === 'evento-de-viaje')!;
    const r = avanzarMundo(a.nucleo, evento.en + 1);
    const d = Object.values(decisionesDe(r.nucleo.mundo))[0];
    if (d) return { n: r.nucleo, id: d.id, t: evento.en };
  }
  throw new Error('ninguna semilla dio una decisión');
}

describe('decisiones', () => {
  it('elegir la opción cara cobra el costo y la resuelve; no se resuelve dos veces', () => {
    const { n, id } = conDecisionAbierta();
    const cara = decisionesDe(n.mundo)[id]!.opciones.find((o) => o.costo > 0)!;
    const antes = n.mundo.empresas['e-jugador']!.finanzas.caja;
    const r = decidir(n, id, cara.id);
    expect(r.nucleo.mundo.empresas['e-jugador']!.finanzas.caja).toBe(antes - cara.costo - impuestoDe(cara.costo, 0.1));
    expect(decisionesDe(r.nucleo.mundo)[id]!.estado).toBe('resuelta');
    expect(r.resultado.movimientos[0]!.concepto).toBe('reparacion');
    expect(() => decidir(r.nucleo, id, cara.id)).toThrow(DecisionInvalida);
  });

  it('opción inexistente se rechaza', () => {
    const { n, id } = conDecisionAbierta();
    expect(() => decidir(n, id, 'nada')).toThrow(DecisionInvalida);
  });

  it('si vence el plazo rige la opción por defecto', () => {
    const { n, id, t } = conDecisionAbierta();
    const d = decisionesDe(n.mundo)[id]!;
    const r = avanzarMundo(n, d.venceMs + 1);
    const res = decisionesDe(r.nucleo.mundo)[id]!;
    expect(res.estado).toBe('resuelta');
    expect(res.elegida).toBe(d.porDefecto);
    expect(res.porOmision).toBe(true);
    expect(d.venceMs - t).toBeGreaterThanOrEqual(PLAZO_DE_DECISION_MS);
  });
});

describe('poda de decisiones viejas', () => {
  const T = Date.parse('2027-03-01T00:00:00Z');
  const dec = (id: string, estado: Decision['estado'], venceMs: number): Decision => ({ id, empresaId: 'e-jugador', pedidoId: id, titulo: 't', texto: 'x', opciones: [], porDefecto: 'a', venceMs, estado });

  it('saca las resueltas de hace más de 30 días y deja las abiertas y las recientes', () => {
    const viejo = T - PODA_DE_DECISIONES_MS - 1;
    const reciente = T - PODA_DE_DECISIONES_MS + 1;
    const r = podarDecisiones({ a: dec('a', 'resuelta', viejo), b: dec('b', 'resuelta', reciente), c: dec('c', 'abierta', viejo) }, T);
    expect(Object.keys(r).sort()).toEqual(['b', 'c']);
  });

  it('si no hay nada para podar devuelve el mismo objeto', () => {
    const m = { a: dec('a', 'abierta', 0) };
    expect(podarDecisiones(m, T)).toBe(m);
  });
});
