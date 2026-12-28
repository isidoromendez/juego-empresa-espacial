import { describe, expect, it } from 'vitest';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';
import { escribirACompaneroDespierto } from './companeros.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';

const nucleo = crearPartida({ semilla: 7, ahoraMs: 1_800_000_000_000, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const miembros = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === EMPRESA_DEL_JUGADOR && !p.candidatura);

describe('escribirACompaneroDespierto', () => {
  it('manda un evento dirigido al compañero', () => {
    const [a, b] = miembros;
    const r = escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a!.id, b!.id, 'Falta combustible en la nave');
    expect(r.aplicada).toBe(true);
    expect(r.salidas[0]?.datos).toMatchObject({ paraPersonaId: b!.id, empresaId: EMPRESA_DEL_JUGADOR });
    expect(String(r.salidas[0]?.datos['texto'])).toContain('Falta combustible');
  });
  it('rechaza escribirse a uno mismo y a gente de afuera', () => {
    const a = miembros[0]!.id;
    expect(escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a, a, 'hola').aplicada).toBe(false);
    expect(escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a, 'no-existe', 'hola').aplicada).toBe(false);
  });
});

import { aplicarDecisionDeNave } from './operaciones.js';
import { faltanteParaVolver } from './combustibleDeNaves.js';

describe('volver vacía desde la Luna', () => {
  it('se rechaza si no alcanza el combustible y el motivo dice cuánto falta; con combustible suficiente se acepta', () => {
    const n = crearPartida({ semilla: 7, ahoraMs: 1_800_000_000_000, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
    const nave = n.mundo.activos['a-nave']!;
    const enLuna = (kg: number) => ({ ...n, mundo: { ...n.mundo, activos: { ...n.mundo.activos, 'a-nave': { ...nave, estado: 'en-luna' as const, ubicacion: { tipo: 'luna' as const, latitudGrados: 0, longitudGrados: 0 }, fisica: { serie: 'Kepler Remolcador', capacidades: ['propulsion', 'bodega', 'tanque'], masaSecaKg: 7500, empujeN: 100000, ispS: 341, tanqueKg: 31200, bodegaKg: 1700, combustibleKg: kg, condicion: 1 } } } } });
    const poco = enLuna(5_000);
    const f = faltanteParaVolver(poco.mundo.activos['a-nave']!, poco.avanzadoHasta)!;
    expect(f.faltanteKg).toBeGreaterThan(0);
    const quien = Object.values(n.mundo.personas).find((p) => p.empresaId === EMPRESA_DEL_JUGADOR && !p.candidatura)!.id;
    const r = aplicarDecisionDeNave(poco, 'a-nave', quien, { decision: 'volver' }, poco.avanzadoHasta);
    expect(r.aplicada).toBe(false);
    expect(r.motivo).toContain(`faltan ${f.faltanteKg} kg`);
    const lleno = enLuna(31200);
    expect(faltanteParaVolver(lleno.mundo.activos['a-nave']!, lleno.avanzadoHasta)).toBeUndefined();
    expect(aplicarDecisionDeNave(lleno, 'a-nave', quien, { decision: 'volver' }, lleno.avanzadoHasta).aplicada).toBe(true);
  });
});
