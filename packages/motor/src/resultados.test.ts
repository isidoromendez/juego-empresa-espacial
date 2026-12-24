import { describe, expect, it } from 'vitest';
import { MAX_HECHOS_PENDIENTES } from '@light-delay/contrato';
import { crearPartida } from './partida.js';
import { hechosDe, registrarHecho } from './resultados.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-18T00:00:00Z');
const G = 'p-orbital';
const mundo = () => crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA }).mundo;
const acierto = { enMs: T0, clase: 'acierto' as const, area: 'pedidos', sujeto: 'e-selene' };

describe('dejar constancia de lo que le pasó a un miembro', () => {
  it('cada hecho queda esperando a su nombre, sea acierto, error o dudoso', () => {
    let m = mundo();
    m = registrarHecho(m, G, acierto);
    m = registrarHecho(m, G, { ...acierto, clase: 'error' });
    m = registrarHecho(m, G, { ...acierto, clase: 'dudoso' });
    expect(hechosDe(m, G).map((h) => h.clase)).toEqual(['acierto', 'error', 'dudoso']);
    expect(hechosDe(m, 'p-selene')).toEqual([]);
  });

  it('el motor no mueve la relación con cuentas: eso lo decide la persona', () => {
    const m = mundo();
    let r = m;
    for (let i = 0; i < 20; i++) r = registrarHecho(r, G, acierto);
    expect(r.personas[G]).toBe(m.personas[G]);
  });

  it('una persona que no existe no rompe nada', () => {
    const m = mundo();
    expect(registrarHecho(m, 'p-nadie', acierto)).toBe(m);
  });

  it('con tope: pasado el límite se descartan los más viejos', () => {
    let m = mundo();
    for (let i = 0; i < MAX_HECHOS_PENDIENTES + 20; i++) m = registrarHecho(m, G, { ...acierto, enMs: T0 + i });
    expect(m.hechosPendientes).toHaveLength(MAX_HECHOS_PENDIENTES);
    expect(m.hechosPendientes![0]!.enMs).toBe(T0 + 20);
  });
});
