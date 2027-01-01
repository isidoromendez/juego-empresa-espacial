import { describe, expect, it } from 'vitest';
import { avisarIncidentes } from './averias.js';
import { cargarRepuestosDespierto, repararAveriaDespierto } from './reparaciones.js';
import { crearPartida } from './motorDePrueba.js';
import type { Nucleo } from './nucleo.js';

const T0 = Date.parse('2026-12-12T00:00:00Z');

const conFalla = (reparableABordo: boolean, repuestosKg: number, enViaje = false): Nucleo => {
  const n = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y' });
  const nave = n.mundo.activos['a-nave']!;
  const fisica = {
    serie: 'S', capacidades: ['propulsion'], masaSecaKg: 8000, empujeN: 30000, ispS: 340, tanqueKg: 20000, bodegaKg: 2000, combustibleKg: 10000, condicion: 0.7,
    repuestosKg,
    averias: [{ id: 'av-1', componente: 'motor' as const, gravedad: 0.2, reparableABordo, repuestosKg: 100, desdeMs: T0 }],
    incidentes: [{ id: 'av-1', enMs: T0, texto: 'Falla de motor.' }],
  };
  return { ...n, mundo: { ...n.mundo, activos: { 'a-nave': { ...nave, pilotoId: 'p-piloto', fisica, ...(enViaje ? { estado: 'en-viaje' as const, trayectoria: { origen: nave.ubicacion, destino: nave.ubicacion, salidaMs: T0, llegadaMs: T0 + 1000 } } : {}) } } } };
};

describe('fallas de las naves en el motor', () => {
  it('lo que pasó se le avisa una sola vez a quien va a bordo', () => {
    const r = avisarIncidentes(conFalla(true, 0));
    expect(r.salidas).toMatchObject([{ tipo: 'incidente-de-nave', datos: { paraPersonaId: 'p-piloto', activoId: 'a-nave' } }]);
    expect(avisarIncidentes(r.nucleo).salidas).toEqual([]);
  });

  it('en vuelo se repara solo lo reparable a bordo y con los repuestos encima, sin pagar nada', () => {
    const si = repararAveriaDespierto(conFalla(true, 100, true), 'e-jugador', 'p-piloto', 'a-nave', 'av-1', T0);
    expect(si.aplicada).toBe(true);
    expect(si.nucleo.mundo.operacionesDeActivosPendientes).toMatchObject([{ tipo: 'reparar', repuestosKg: 100 }]);
    expect(repararAveriaDespierto(conFalla(true, 50, true), 'e-jugador', 'p-piloto', 'a-nave', 'av-1', T0).motivo).toMatch(/hacen falta 100 kg/);
    expect(repararAveriaDespierto(conFalla(false, 500, true), 'e-jugador', 'p-piloto', 'a-nave', 'av-1', T0).motivo).toMatch(/en puerto/);
  });

  it('en puerto la que no se arregla a bordo la hace el taller y se paga', () => {
    const n = conFalla(false, 0);
    const rico = { ...n, mundo: { ...n.mundo, empresas: { ...n.mundo.empresas, 'e-jugador': { ...n.mundo.empresas['e-jugador']!, finanzas: { ...n.mundo.empresas['e-jugador']!.finanzas, caja: 100_000 } } } } };
    const r = repararAveriaDespierto(rico, 'e-jugador', 'p-piloto', 'a-nave', 'av-1', T0);
    expect(r.aplicada).toBe(true);
    expect(r.nucleo.mundo.empresas['e-jugador']!.finanzas.caja).toBeLessThan(100_000);
    expect(cargarRepuestosDespierto(rico, 'e-jugador', 'p-piloto', 'a-nave', 9999, T0).motivo).toMatch(/En la bodega entran/);
    expect(cargarRepuestosDespierto(rico, 'e-jugador', 'p-piloto', 'a-nave', 200, T0).aplicada).toBe(true);
  });
});
