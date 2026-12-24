import { describe, expect, it } from 'vitest';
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

describe('eventos de viaje', () => {
  it('a mitad de camino alguien le escribe al dueño, con demora, una sola vez', () => {
    const base = sinGerente(crearPartida({ semilla: 7, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA }));
    const { n, t, id } = hastaUnPedidoDeIda(base);
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto')!.id;
    const a = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    const r = avanzarMundo(a.nucleo, a.llegadaMs + 1);
    const msgs = r.salidas.filter((s) => s.tipo === 'mensaje-de-iniciativa');
    expect(msgs).toHaveLength(1);
    const d = msgs[0]!.datos as { txMs: number; demoraMs: number; texto: string; canalId: string };
    expect(d.txMs).toBeGreaterThan(t);
    expect(d.txMs).toBeLessThan(a.llegadaMs);
    expect(d.demoraMs).toBeGreaterThan(0);
    expect(d.texto.length).toBeGreaterThan(20);
    expect(d.canalId.startsWith('c-p-')).toBe(true);
  });
});
