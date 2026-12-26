import { describe, expect, it } from 'vitest';
import type { FisicaDeActivo } from '@light-delay/contrato';
import { avanzarMundo } from './mundo.js';
import { PedidoInvalido, REGRESO_MS, DESCARGA_MS, aceptarPedido, origenDe, pedidosDe, queFaltaParaCumplir } from './pedidos.js';
import { cargarCombustibleDespierto } from './cargaDeCombustible.js';
import { crearPartida } from './partida.js';
import { sinGerente } from './pruebas.js';
import type { Nucleo } from './nucleo.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const HORA = 3_600_000;
const FISICA: FisicaDeActivo = { serie: 'Remolcador', capacidades: ['propulsion', 'bodega', 'tanque'], masaSecaKg: 10_700, empujeN: 207_000, ispS: 333, tanqueKg: 43_800, bodegaKg: 2_300, combustibleKg: 43_800, condicion: 0.66 };
const nuevo = (): Nucleo => sinGerente(crearPartida({ semilla: 1, ahoraMs: Date.parse('2026-12-12T00:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA }));

/** Un mundo con un pedido de ida abierto y la nave con la ficha física dada. */
function conNave(fisica: FisicaDeActivo) {
  const base = nuevo();
  for (let t = base.avanzadoHasta + 6 * HORA; t < base.avanzadoHasta + 10 * 24 * HORA; t += 6 * HORA) {
    const n = avanzarMundo(base, t).nucleo;
    const p = Object.values(pedidosDe(n.mundo)).find((x) => x.estado === 'abierto' && origenDe(x) === 'tierra');
    if (!p) continue;
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!;
    const piloto = Object.values(n.mundo.personas).find((x) => x.empresaId === 'e-jugador' && x.puesto === 'Piloto')!.id;
    const mundo = { ...n.mundo, activos: { ...n.mundo.activos, [nave.id]: { ...nave, unidadId: 'u-1', fisica } } };
    return { n: { ...n, mundo }, t, pedidoId: p.id, naveId: nave.id, piloto };
  }
  throw new Error('no llegó ningún pedido');
}

describe('combustible de las naves en el motor', () => {
  it('con el tanque lleno sale y deja la orden de quemar lo que necesita', () => {
    const { n, t, pedidoId, naveId, piloto } = conNave(FISICA);
    const a = aceptarPedido(n, 'e-jugador', pedidoId, naveId, piloto, t);
    const ops = a.nucleo.mundo.operacionesDeActivosPendientes ?? [];
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: 'quemar', id: `quemar:viaje:${pedidoId}`, unidadId: 'u-1' });
    expect((ops[0] as { kg: number }).kg).toBeGreaterThan(10_000);
    expect((ops[0] as { kg: number }).kg).toBeLessThan(FISICA.tanqueKg);
  });

  it('sin combustible suficiente no sale y dice cuánto falta', () => {
    const { n, t, pedidoId, naveId, piloto } = conNave({ ...FISICA, combustibleKg: 5_000 });
    expect(() => aceptarPedido(n, 'e-jugador', pedidoId, naveId, piloto, t)).toThrow(PedidoInvalido);
    expect(() => aceptarPedido(n, 'e-jugador', pedidoId, naveId, piloto, t)).toThrow(/faltan/);
    expect(queFaltaParaCumplir(n.mundo, pedidosDe(n.mundo)[pedidoId]!).join(' ')).toMatch(/combustible/);
  });

  it('sin ficha física (el motor solo, en los tests) no se exige combustible', () => {
    const base = nuevo();
    const n = avanzarMundo(base, base.avanzadoHasta + 12 * HORA).nucleo;
    expect(Object.values(n.mundo.activos).every((a) => a.fisica === undefined)).toBe(true);
    expect(n.mundo.operacionesDeActivosPendientes).toBeUndefined();
  });

  it('volver vacía también cuesta combustible: si no alcanza, se queda en la Luna y avisa', () => {
    const { n, t, pedidoId, naveId, piloto } = conNave(FISICA);
    const a = aceptarPedido(n, 'e-jugador', pedidoId, naveId, piloto, t);
    // En la Luna la nave queda con poco combustible (la foto la compone el proveedor).
    const enLuna = avanzarMundo(a.nucleo, a.llegadaMs + 1).nucleo;
    const seca = { ...enLuna, mundo: { ...enLuna.mundo, activos: { ...enLuna.mundo.activos, [naveId]: { ...enLuna.mundo.activos[naveId]!, fisica: { ...FISICA, combustibleKg: 2_000 } } } } };
    const r = avanzarMundo(seca, a.llegadaMs + DESCARGA_MS + REGRESO_MS + 1);
    expect(r.nucleo.mundo.activos[naveId]!.estado).toBe('en-luna');
    expect(r.salidas.some((s) => s.tipo === 'nave-sin-combustible')).toBe(true);
    // Con el tanque lleno vuelve y deja la orden de quemar.
    const llena = { ...enLuna, mundo: { ...enLuna.mundo, activos: { ...enLuna.mundo.activos, [naveId]: { ...enLuna.mundo.activos[naveId]!, fisica: FISICA } } } };
    const v = avanzarMundo(llena, a.llegadaMs + DESCARGA_MS + REGRESO_MS + 1);
    expect(v.nucleo.mundo.activos[naveId]!.estado).toBe('en-tierra');
    expect((v.nucleo.mundo.operacionesDeActivosPendientes ?? []).some((o) => o.tipo === 'quemar' && o.id.startsWith('quemar:regreso:'))).toBe(true);
  });

  it('cargar combustible: solo lo que cabe, de una nave de la empresa y parada en un sitio', () => {
    const { n, t, naveId } = conNave({ ...FISICA, combustibleKg: 10_000 });
    const miembro = Object.values(n.mundo.personas).find((x) => x.empresaId === 'e-jugador' && !x.candidatura)!.id;
    const ok = cargarCombustibleDespierto(n, 'e-jugador', miembro, naveId, 20_000, t);
    expect(ok.aplicada).toBe(true);
    expect(ok.nucleo.mundo.operacionesDeActivosPendientes).toEqual([{ tipo: 'cargar', id: `cargar:${naveId}:${t}:20000`, unidadId: 'u-1', kg: 20_000, empresaId: 'e-jugador', sitio: 'tierra', enMs: t }]);
    // Lo pendiente cuenta: ya hay 20.000 kg por cargar, en el tanque quedan 13.800 kg de lugar.
    const demas = cargarCombustibleDespierto(ok.nucleo, 'e-jugador', miembro, naveId, 20_000, t + 1);
    expect(demas.aplicada).toBe(false);
    expect(demas.motivo).toMatch(/entran 13800/);
    expect(cargarCombustibleDespierto(n, 'e-jugador', miembro, naveId, -5, t).aplicada).toBe(false);
    expect(cargarCombustibleDespierto(n, 'e-jugador', miembro, 'a-inexistente', 5, t).aplicada).toBe(false);
  });
});
