import { describe, expect, it } from 'vitest';
import { contadorDe, historialDe } from '@light-delay/personas';
import type { Nucleo } from './nucleo.js';
import { crearPartida } from './partida.js';
import { PASO_DE_CONFIANZA, TOPE_DE_CONFIANZA_POR_HISTORIAL, pesoDelHecho, registrarHecho } from './resultados.js';

const T0 = Date.parse('2026-12-18T00:00:00Z');
const G = 'p-orbital';

function conRasgos(rasgos: Partial<Nucleo['mundo']['personas'][string]['rasgos']>): Nucleo['mundo'] {
  const n = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
  const g = n.mundo.personas[G]!;
  return { ...n.mundo, personas: { ...n.mundo.personas, [G]: { ...g, rasgos: { ...g.rasgos, ...rasgos } } } };
}
const confianza = (m: Nucleo['mundo']) => m.personas[G]!.relaciones['e-jugador']!.confianza;
const acierto = { enMs: T0, clase: 'acierto' as const, area: 'pedidos', sujeto: 'e-selene' };

describe('anotar lo que le pasó a un miembro', () => {
  it('un acierto suma al historial y sube la confianza', () => {
    const m = conRasgos({});
    const r = registrarHecho(m, G, acierto);
    expect(contadorDe(historialDe(r, G), 'acierto', 'pedidos', 'e-selene')).toBe(1);
    expect(confianza(r)).toBeGreaterThan(confianza(m));
  });

  it('un error baja más de lo que un acierto sube', () => {
    const m = conRasgos({});
    const sube = confianza(registrarHecho(m, G, acierto)) - confianza(m);
    const baja = confianza(m) - confianza(registrarHecho(m, G, { ...acierto, clase: 'error' }));
    expect(baja).toBeGreaterThan(sube);
  });

  it('lo dudoso se anota pero no mueve nada', () => {
    const m = conRasgos({});
    const r = registrarHecho(m, G, { ...acierto, clase: 'dudoso' });
    expect(contadorDe(historialDe(r, G), 'dudoso', 'pedidos')).toBe(1);
    expect(r.personas[G]).toBe(m.personas[G]);
  });

  it('la personalidad pesa: el cauteloso sube poco con un acierto y baja mucho con un error; el ambicioso, al revés', () => {
    const cauteloso = conRasgos({ cautela: 1, ambicion: 0 });
    const ambicioso = conRasgos({ cautela: 0, ambicion: 1 });
    const sube = (m: Nucleo['mundo']) => confianza(registrarHecho(m, G, acierto)) - confianza(m);
    const baja = (m: Nucleo['mundo']) => confianza(m) - confianza(registrarHecho(m, G, { ...acierto, clase: 'error' }));
    expect(sube(ambicioso)).toBeGreaterThan(sube(cauteloso));
    expect(baja(cauteloso)).toBeGreaterThan(baja(ambicioso));
    expect(pesoDelHecho(cauteloso.personas[G]!, 'dudoso')).toBe(0);
  });

  it('una buena racha no pasa el tope de confianza por historial', () => {
    let m = conRasgos({ ambicion: 1, cautela: 0 });
    for (let i = 0; i < 100; i++) m = registrarHecho(m, G, acierto);
    expect(confianza(m)).toBeLessThanOrEqual(TOPE_DE_CONFIANZA_POR_HISTORIAL);
    expect(confianza(m)).toBeGreaterThan(TOPE_DE_CONFIANZA_POR_HISTORIAL - PASO_DE_CONFIANZA * 2);
    expect(contadorDe(historialDe(m, G), 'acierto', 'pedidos')).toBe(100); // sigue contando
  });

  it('si la confianza ya estaba más arriba por el trato del dueño, los aciertos no la bajan', () => {
    const base = conRasgos({});
    const g = base.personas[G]!;
    const m = { ...base, personas: { ...base.personas, [G]: { ...g, relaciones: { 'e-jugador': { ...g.relaciones['e-jugador']!, confianza: 0.9 } } } } };
    expect(confianza(registrarHecho(m, G, acierto))).toBe(0.9);
  });

  it('una persona que no existe no rompe nada', () => {
    const m = conRasgos({});
    expect(registrarHecho(m, 'p-nadie', acierto)).toBe(m);
  });
});
