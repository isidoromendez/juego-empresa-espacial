import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { aceptarPedido, pedidosDe } from './pedidos.js';
import { crearPartida } from './partida.js';

const HORA = 3_600_000;

describe('eventos de viaje', () => {
  it('a mitad de camino alguien le escribe al dueño, con demora, una sola vez', () => {
    const base = crearPartida({ semilla: 7, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' });
    const t = base.avanzadoHasta + 2 * HORA;
    const n = avanzarMundo(base, t).nucleo;
    const id = Object.values(pedidosDe(n.mundo)).find((p) => p.estado === 'abierto')!.id;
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
