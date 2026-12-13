import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { AvisoInvalido, CANDIDATOS_POR_AVISO, avisosDe, publicarAviso } from './contratacion.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { proyectar } from './proyecciones.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;
const partida = () => crearPartida({ semilla: 7, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const candidatos = (n: ReturnType<typeof partida>) => Object.values(n.mundo.personas).filter((p) => p.candidatura);

describe('avisos y candidatos', () => {
  it('publicar agenda tres candidaturas y deja el aviso abierto', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    expect(avisosDe(nucleo.mundo)[avisoId]).toMatchObject({ estado: 'abierto', recibidos: 0, esperados: CANDIDATOS_POR_AVISO });
    expect(nucleo.agenda.filter((e) => e.tipo === 'candidatura')).toHaveLength(3);
  });

  it('con el tiempo aparecen los tres candidatos y el aviso se cierra', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    const poco = avanzarMundo(nucleo, T0 + 20 * 60_000).nucleo;
    expect(candidatos(poco)).toHaveLength(0); // el primero tarda al menos 30 minutos
    const final = avanzarMundo(nucleo, T0 + 40 * HORA);
    const cs = candidatos(final.nucleo);
    expect(cs).toHaveLength(3);
    expect(cs.every((c) => c.empresaId === null && c.puesto === 'Piloto' && c.candidatura!.avisoId === avisoId)).toBe(true);
    expect(new Set(cs.map((c) => c.id)).size).toBe(3);
    expect(avisosDe(final.nucleo.mundo)[avisoId]!.estado).toBe('cerrado');
    expect(final.salidas.filter((s) => s.tipo === 'candidato-nuevo')).toHaveLength(3);
  });

  it('es determinístico: la misma semilla da los mismos candidatos', () => {
    const a = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Mecánico', T0).nucleo, T0 + 40 * HORA).nucleo;
    const b = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Mecánico', T0).nucleo, T0 + 40 * HORA).nucleo;
    expect(a).toEqual(b);
  });

  it('rechaza puestos que no existen, empresas sin dueño y avisos repetidos', () => {
    expect(() => publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Astronauta', T0)).toThrow(AvisoInvalido);
    expect(() => publicarAviso(partida(), 'e-orbital', 'Piloto', T0)).toThrow(AvisoInvalido);
    const { nucleo } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    expect(() => publicarAviso(nucleo, EMPRESA_DEL_JUGADOR, 'Piloto', T0)).toThrow(AvisoInvalido);
    expect(() => publicarAviso(nucleo, EMPRESA_DEL_JUGADOR, 'Mecánico', T0)).not.toThrow();
  });

  it('los candidatos no suman sueldos ni canales, y las proyecciones no muestran rasgos ni defectos', () => {
    const final = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    const antes = partida().mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.sueldos.length;
    expect(final.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.sueldos).toHaveLength(antes);
    const p = proyectar(final);
    expect(p.filter((x) => x.ruta.includes('/candidaturas/'))).toHaveLength(3);
    expect(p.filter((x) => x.ruta.includes('/avisos/'))).toHaveLength(1);
    expect(p.some((x) => x.ruta.includes('/canales/c-p-c-'))).toBe(false);
    const texto = JSON.stringify(p);
    expect(texto).not.toMatch(/rasgos|defectos|cautela|temerario/);
  });
});
