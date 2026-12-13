import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { PedidoInvalido, aceptarPedido, pedidosDe, REGRESO_MS, DESCARGA_MS } from './pedidos.js';
import { crearPartida } from './partida.js';
import type { Nucleo } from './nucleo.js';

const MIN = 60_000;
const HORA = 60 * MIN;
const nuevo = (): Nucleo => crearPartida({ semilla: 1, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const conPedido = (): { n: Nucleo; id: string; nave: string; piloto: string; t: number } => {
  const base = nuevo();
  const t = base.avanzadoHasta + 2 * HORA;
  const n = avanzarMundo(base, t).nucleo;
  const id = Object.values(pedidosDe(n.mundo)).find((p) => p.estado === 'abierto')!.id;
  const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
  const piloto = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto')!.id;
  return { n, id, nave, piloto, t };
};

describe('pedidos de clientes', () => {
  it('llega un primer pedido abierto en la primera hora', () => {
    const { n } = conPedido();
    expect(Object.values(pedidosDe(n.mundo)).some((p) => p.estado === 'abierto' && p.pago > 0)).toBe(true);
  });

  it('aceptar manda la nave en viaje; al llegar se cobra y vuelve a la Tierra', () => {
    const { n, id, nave, piloto, t } = conPedido();
    const a = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    expect(a.nucleo.mundo.activos[nave]!.estado).toBe('en-viaje');
    expect(pedidosDe(a.nucleo.mundo)[id]!.estado).toBe('en-curso');
    const cajaAntes = a.nucleo.mundo.empresas['e-jugador']!.finanzas.caja;
    const llegada = avanzarMundo(a.nucleo, a.llegadaMs + 1);
    expect(pedidosDe(llegada.nucleo.mundo)[id]!.estado).toBe('entregado');
    expect(llegada.nucleo.mundo.activos[nave]!.estado).toBe('en-luna');
    expect(llegada.nucleo.mundo.empresas['e-jugador']!.finanzas.caja).toBeGreaterThan(cajaAntes);
    const vuelta = avanzarMundo(llegada.nucleo, a.llegadaMs + DESCARGA_MS + REGRESO_MS + 1);
    expect(vuelta.nucleo.mundo.activos[nave]!.estado).toBe('en-tierra');
    expect(vuelta.nucleo.mundo.activos[nave]!.pilotoId).toBeUndefined();
  });

  it('rechaza nave ocupada, piloto ocupado o pedido ajeno', () => {
    const { n, id, nave, piloto, t } = conPedido();
    const a = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    expect(() => aceptarPedido(a.nucleo, 'e-jugador', id, nave, piloto, t)).toThrow(PedidoInvalido);
    expect(() => aceptarPedido(n, 'e-jugador', 'nada', nave, piloto, t)).toThrow(PedidoInvalido);
    expect(() => aceptarPedido(n, 'e-jugador', id, nave, 'nadie', t)).toThrow(PedidoInvalido);
  });
});
