import { describe, expect, it } from 'vitest';
import { DecisionInvalida, PLAZO_DE_DECISION_MS, decidir, decisionesDe } from './decisiones.js';
import { avanzarMundo } from './mundo.js';
import { aceptarPedido, pedidosDe } from './pedidos.js';
import { crearPartida } from './partida.js';
import type { Nucleo } from './nucleo.js';

const HORA = 3_600_000;

/** Busca una semilla cuyo suceso sea una decisión y devuelve el mundo justo con la decisión abierta. */
function conDecisionAbierta(): { n: Nucleo; id: string; t: number } {
  for (let semilla = 1; semilla < 60; semilla++) {
    const base = crearPartida({ semilla, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' });
    const t = base.avanzadoHasta + 2 * HORA;
    const n = avanzarMundo(base, t).nucleo;
    const ped = Object.values(pedidosDe(n.mundo)).find((p) => p.estado === 'abierto')!;
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto')!.id;
    const a = aceptarPedido(n, 'e-jugador', ped.id, nave, piloto, t);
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
    expect(r.nucleo.mundo.empresas['e-jugador']!.finanzas.caja).toBe(antes - cara.costo);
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
