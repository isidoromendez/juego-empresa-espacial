import { describe, expect, it } from 'vitest';
import { criteriosDe, decidirSobrePedido, deberiaConsultar, disposicionAResolverSolo, gerenteDe, importanciaDelPedido, pacienciaConLaNaveMs } from './gerencia.js';
import { agregarDato, type DatoDeMemoria, type MemoriaDeMiembro } from '@light-delay/personas';
import type { DatosMundo, Persona } from './nucleo.js';
import { RELACION_INICIAL } from '@light-delay/personas';
import { estadoInicial } from './agenda.js';

const HORA = 3_600_000;
const persona = (id: string, puesto: string, rasgos: Partial<Persona['rasgos']> = {}): Persona => ({
  id,
  nombre: id,
  puesto,
  empresaId: 'e1',
  ubicacion: { x: 0, y: 0, z: 0 } as never,
  rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5, ...rasgos },
  defectos: [],
  relaciones: {},
});
const azar = () => estadoInicial<DatosMundo>(1, 0, { empresas: {}, personas: {}, activos: {}, contadorMatriculas: 0 }).azar;
const dato = (id: string, estructura: Record<string, unknown>, extra: Partial<DatoDeMemoria> = {}): DatoDeMemoria => ({ id, clase: 'criterio', texto: id, estructura, origen: 'dueno-en-chat', desdeMs: 0, ...extra });
const memoria = (...datos: DatoDeMemoria[]): MemoriaDeMiembro => datos.reduce((m, d) => agregarDato(m, d, 0), { personaId: 'g', datos: [] } as MemoriaDeMiembro);

describe('gerencia', () => {
  it('el gerente es quien tiene el puesto de operaciones en esa empresa', () => {
    const g = persona('g', 'Gerente de operaciones');
    const mundo = { empresas: {}, activos: {}, contadorMatriculas: 0, personas: { g, p: persona('p', 'Piloto'), o: { ...persona('o', 'Gerente de operaciones'), empresaId: 'e2' } } } as DatosMundo;
    expect(gerenteDe(mundo, 'e1')?.id).toBe('g');
    expect(gerenteDe(mundo, 'e3')).toBeUndefined();
  });

  it('el ambicioso y poco cauteloso se anima a resolver solo; el cauteloso consulta más', () => {
    const audaz = persona('a', 'Gerente de operaciones', { ambicion: 0.9, cautela: 0.1 });
    const prudente = persona('b', 'Gerente de operaciones', { ambicion: 0.1, cautela: 0.9 });
    expect(disposicionAResolverSolo(audaz)).toBeGreaterThan(disposicionAResolverSolo(prudente) + 0.3);
    expect(deberiaConsultar(audaz, RELACION_INICIAL, {})).toBe(false);
    expect(deberiaConsultar(prudente, RELACION_INICIAL, {})).toBe(true);
  });

  it('confiar en el dueño lo anima un poco más', () => {
    const p = persona('c', 'Gerente de operaciones');
    expect(disposicionAResolverSolo(p, { ...RELACION_INICIAL, confianza: 0.8 })).toBeGreaterThan(disposicionAResolverSolo(p, { ...RELACION_INICIAL, confianza: -0.8 }));
  });

  it('un pedido chico lo acepta casi cualquiera; uno grande lo consulta el prudente', () => {
    const prudente = persona('b', 'Gerente de operaciones', { ambicion: 0.1, cautela: 0.9 });
    expect(importanciaDelPedido(36_000)).toBeLessThan(importanciaDelPedido(54_000));
    expect(decidirSobrePedido(prudente, RELACION_INICIAL, {}, 31_000, azar()).decision).toBe('aceptar');
    expect(decidirSobrePedido(prudente, RELACION_INICIAL, {}, 60_000, azar()).decision).toBe('consultar');
  });

  it('lo que dijo el dueño le gana a la personalidad', () => {
    const prudente = persona('b', 'Gerente de operaciones', { ambicion: 0.1, cautela: 0.9 });
    const audaz = persona('a', 'Gerente de operaciones', { ambicion: 0.9, cautela: 0.1 });
    expect(decidirSobrePedido(prudente, RELACION_INICIAL, { autonomia: 'decide-solo' }, 60_000, azar()).decision).toBe('aceptar');
    expect(decidirSobrePedido(audaz, RELACION_INICIAL, { autonomia: 'consulta-siempre' }, 31_000, azar()).decision).toBe('consultar');
    expect(decidirSobrePedido(audaz, RELACION_INICIAL, { pagoMaximoSinConsultar: 40_000 }, 45_000, azar()).decision).toBe('consultar');
    expect(decidirSobrePedido(prudente, RELACION_INICIAL, { pagoMaximoSinConsultar: 40_000 }, 35_000, azar()).decision).toBe('aceptar');
  });

  it('los criterios se leen de la memoria: manda lo último que dijo el dueño, y lo vencido no cuenta', () => {
    const m = memoria(
      dato('viejo', { autonomia: 'consulta-siempre' }, { desdeMs: 1 * HORA }),
      dato('nuevo', { autonomia: 'decide-solo', pagoMaximoSinConsultar: 50_000 }, { desdeMs: 5 * HORA }),
      dato('vencido', { pagoMaximoSinConsultar: 1 }, { desdeMs: 9 * HORA, venceMs: 10 * HORA }),
      dato('basura', { autonomia: 'cualquier-cosa', pagoMaximoSinConsultar: 'mucho' }, { desdeMs: 8 * HORA }),
    );
    expect(criteriosDe(m, 20 * HORA)).toEqual({ autonomia: 'decide-solo', pagoMaximoSinConsultar: 50_000 });
    expect(criteriosDe({ personaId: 'g', datos: [] }, 0)).toEqual({});
  });

  it('el ambicioso espera más una carga de vuelta que el cauteloso', () => {
    const espera = (r: Partial<Persona['rasgos']>) => pacienciaConLaNaveMs(persona('x', 'Gerente de operaciones', r));
    expect(espera({ ambicion: 1, cautela: 0 })).toBe(72 * HORA);
    expect(espera({ ambicion: 0, cautela: 1 })).toBe(6 * HORA);
  });
});
