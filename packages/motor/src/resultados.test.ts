import { describe, expect, it } from 'vitest';
import { contadorDe, historialDe } from '@light-delay/personas';
import { crearPartida } from './partida.js';
import { registrarHecho } from './resultados.js';

const T0 = Date.parse('2026-12-18T00:00:00Z');
const G = 'p-orbital';
const mundo = () => crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' }).mundo;
const acierto = { enMs: T0, clase: 'acierto' as const, area: 'pedidos', sujeto: 'e-selene' };

describe('anotar lo que le pasó a un miembro', () => {
  it('cada hecho suma al historial, sea acierto, error o dudoso', () => {
    let m = mundo();
    m = registrarHecho(m, G, acierto);
    m = registrarHecho(m, G, { ...acierto, clase: 'error' });
    m = registrarHecho(m, G, { ...acierto, clase: 'dudoso' });
    expect(contadorDe(historialDe(m, G), 'acierto', 'pedidos', 'e-selene')).toBe(1);
    expect(contadorDe(historialDe(m, G), 'error', 'pedidos', 'e-selene')).toBe(1);
    expect(contadorDe(historialDe(m, G), 'dudoso', 'pedidos')).toBe(1);
  });

  it('el motor no mueve la relación con cuentas: eso lo decide la persona al leer su historial', () => {
    const m = mundo();
    let r = m;
    for (let i = 0; i < 20; i++) r = registrarHecho(r, G, acierto);
    expect(r.personas[G]).toBe(m.personas[G]);
  });

  it('una persona que no existe no rompe nada', () => {
    const m = mundo();
    expect(registrarHecho(m, 'p-nadie', acierto)).toBe(m);
  });
});
