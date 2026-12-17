import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { PedidoInvalido, aceptarPedido, origenDe, pedidosDe, REGRESO_MS, DESCARGA_MS } from './pedidos.js';
import { crearPartida } from './partida.js';
import { sinGerente } from './pruebas.js';
import type { Nucleo } from './nucleo.js';

const MIN = 60_000;
const HORA = 60 * MIN;
const nuevo = (): Nucleo => sinGerente(crearPartida({ semilla: 1, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' }));
/** Avanza de a 6 horas hasta que haya un pedido abierto que salga de la Tierra (el sentido se sortea). */
function hastaUnPedidoDeIda(base: Nucleo): { n: Nucleo; t: number; id: string } {
  for (let t = base.avanzadoHasta + 6 * HORA; t < base.avanzadoHasta + 10 * 24 * HORA; t += 6 * HORA) {
    const n = avanzarMundo(base, t).nucleo;
    const p = Object.values(pedidosDe(n.mundo)).find((x) => x.estado === 'abierto' && origenDe(x) === 'tierra');
    if (p) return { n, t, id: p.id };
  }
  throw new Error('no llegó ningún pedido de ida');
}
const conPedido = (): { n: Nucleo; id: string; nave: string; piloto: string; t: number } => {
  const { n, id, t } = hastaUnPedidoDeIda(nuevo());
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

describe('pedidos de ida y de vuelta', () => {
  /** Avanza hasta que haya un pedido abierto que sale de la Luna. */
  const hastaUnPedidoDeVuelta = (base: Nucleo): { n: Nucleo; t: number; id: string } => {
    for (let t = base.avanzadoHasta + 6 * HORA; t < base.avanzadoHasta + 10 * 24 * HORA; t += 6 * HORA) {
      const n = avanzarMundo(base, t).nucleo;
      const p = Object.values(pedidosDe(n.mundo)).find((x) => x.estado === 'abierto' && origenDe(x) === 'luna');
      if (p) return { n, t, id: p.id };
    }
    throw new Error('no llegó ningún pedido de vuelta');
  };

  it('el cliente sortea los dos sentidos, sin mirar dónde están las naves', () => {
    const base = nuevo();
    const n = avanzarMundo(base, base.avanzadoHasta + 30 * 24 * HORA).nucleo;
    const pedidos = Object.values(pedidosDe(n.mundo));
    expect(pedidos.length).toBeGreaterThan(20);
    const vuelta = pedidos.filter((p) => origenDe(p) === 'luna');
    expect(vuelta.length).toBeGreaterThan(0);
    expect(vuelta.length).toBeLessThan(pedidos.length);
    for (const p of pedidos) expect(p.destino).toBe(origenDe(p) === 'luna' ? 'tierra' : 'luna');
  });

  it('un pedido sin origen guardado (de antes) sale de la Tierra', () => {
    const { n, id } = conPedido();
    const { origen: _o, ...viejo } = pedidosDe(n.mundo)[id]!;
    void _o;
    expect(origenDe(viejo)).toBe('tierra');
  });

  it('un pedido de la Luna no se acepta con una nave que está en la Tierra', () => {
    const base = nuevo();
    const { n, id, t } = hastaUnPedidoDeVuelta(base);
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto')!.id;
    expect(() => aceptarPedido(n, 'e-jugador', id, nave, piloto, t)).toThrow(/no está en la Luna/);
  });

  it('una nave que espera en la Luna toma un pedido de vuelta: sigue con su piloto, no vuelve vacía y al llegar a la Tierra cobra y queda libre', () => {
    // Ida: se entrega en la Luna.
    const { n, id, nave, piloto, t } = conPedido();
    const ida = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    const enLaLuna = avanzarMundo(ida.nucleo, ida.llegadaMs + 1).nucleo;
    expect(enLaLuna.mundo.activos[nave]!.estado).toBe('en-luna');
    expect(enLaLuna.agenda.some((e) => e.tipo === 'decision-de-nave')).toBe(true);

    // Aparece un pedido de vuelta (se agrega uno para no depender del sorteo).
    const pedidoDeVuelta = { id: 'ped-vuelta', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Ilmenita refinada', kg: 400, origen: 'luna', destino: 'tierra', pago: 42_000, venceMs: ida.llegadaMs + 40 * HORA, estado: 'abierto' } as const;
    const conPedidoDeVuelta: Nucleo = { ...enLaLuna, mundo: { ...enLaLuna.mundo, pedidos: { ...pedidosDe(enLaLuna.mundo), [pedidoDeVuelta.id]: pedidoDeVuelta } } };

    // Otro piloto no puede: la nave ya tiene el suyo. Sin nombrar piloto, sigue con el de a bordo.
    const otro = Object.values(conPedidoDeVuelta.mundo.personas).find((p) => p.empresaId === 'e-jugador' && p.puesto === 'Piloto' && p.id !== piloto);
    if (otro) expect(() => aceptarPedido(conPedidoDeVuelta, 'e-jugador', 'ped-vuelta', nave, otro.id, ida.llegadaMs + 14 * HORA)).toThrow(PedidoInvalido);
    const ahora = ida.llegadaMs + 20 * HORA;
    const vuelta = aceptarPedido(conPedidoDeVuelta, 'e-jugador', 'ped-vuelta', nave, undefined, ahora);
    expect(vuelta.nucleo.mundo.activos[nave]!.estado).toBe('en-viaje');
    expect(vuelta.nucleo.mundo.activos[nave]!.pilotoId).toBe(piloto);
    expect(vuelta.nucleo.mundo.activos[nave]!.trayectoria!.inversa).toBe(true);
    expect(vuelta.llegadaMs).toBe(ahora + 72 * HORA);
    expect(vuelta.nucleo.agenda.some((e) => e.tipo === 'regreso-de-nave' || e.tipo === 'decision-de-nave')).toBe(false);

    // Al llegar: cobra, la nave queda en la Tierra y el piloto libre. El regreso vacío viejo ya no pasa.
    const cajaAntes = vuelta.nucleo.mundo.empresas['e-jugador']!.finanzas.caja;
    const fin = avanzarMundo(vuelta.nucleo, ida.llegadaMs + DESCARGA_MS + REGRESO_MS + 10 * HORA + 1);
    expect(pedidosDe(fin.nucleo.mundo)['ped-vuelta']!.estado).toBe('entregado');
    expect(fin.nucleo.mundo.activos[nave]!.estado).toBe('en-tierra');
    expect(fin.nucleo.mundo.activos[nave]!.pilotoId).toBeUndefined();
    expect(fin.nucleo.mundo.empresas['e-jugador']!.finanzas.caja).toBeGreaterThan(cajaAntes);
  });

  it('desde la Luna la nave no sale hasta terminar de descargar', () => {
    const { n, id, nave, piloto, t } = conPedido();
    const ida = aceptarPedido(n, 'e-jugador', id, nave, piloto, t);
    const enLaLuna = avanzarMundo(ida.nucleo, ida.llegadaMs + 1).nucleo;
    const pedidoDeVuelta = { id: 'ped-vuelta', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Ilmenita refinada', kg: 400, origen: 'luna', destino: 'tierra', pago: 42_000, venceMs: ida.llegadaMs + 40 * HORA, estado: 'abierto' } as const;
    const conPedidoDeVuelta: Nucleo = { ...enLaLuna, mundo: { ...enLaLuna.mundo, pedidos: { ...pedidosDe(enLaLuna.mundo), [pedidoDeVuelta.id]: pedidoDeVuelta } } };
    const vuelta = aceptarPedido(conPedidoDeVuelta, 'e-jugador', 'ped-vuelta', nave, undefined, ida.llegadaMs + 2 * HORA);
    expect(vuelta.llegadaMs).toBe(ida.llegadaMs + DESCARGA_MS + 72 * HORA);
  });
});
