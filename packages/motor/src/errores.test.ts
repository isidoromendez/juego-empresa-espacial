import { describe, expect, it } from 'vitest';
import { anotarCompromisoRoto, anotarErrorClaro, contradiceAlDueno, verificarAceptacion } from './errores.js';
import { contadorDe, historialDe } from '@light-delay/personas';
import { conMemoria } from '@light-delay/personas';
import type { DatosMundo, Nucleo } from './nucleo.js';
import { crearPartida } from './partida.js';

const T0 = Date.parse('2026-12-18T00:00:00Z');
const base = (): DatosMundo => crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' }).mundo;
const G = 'p-orbital';
/** Un segundo miembro de otro puesto y otra personalidad, para probar que nada depende del gerente. */
const conOtroMiembro = (m: DatosMundo, rasgos: Partial<Nucleo['mundo']['personas'][string]['rasgos']>): DatosMundo => {
  const g = m.personas[G]!;
  return { ...m, personas: { ...m.personas, 'p-otro': { ...g, id: 'p-otro', puesto: 'Contadora', rasgos: { ...g.rasgos, ...rasgos }, relaciones: { 'e-jugador': { ...g.relaciones['e-jugador']! } } } } };
};
const sinInduccion = (m: DatosMundo): DatosMundo => {
  const { fase: _f, ...resto } = m;
  void _f;
  return resto as DatosMundo;
};
const conInstruccion = (m: DatosMundo, personaId: string, estructura: Record<string, number | string>): DatosMundo =>
  conMemoria(m, { personaId, datos: [{ id: 'i1', clase: 'criterio', texto: 'instrucción del dueño', estructura, origen: 'dueno-en-chat', desdeMs: 0 }] });
const confianza = (m: DatosMundo, id: string) => m.personas[id]!.relaciones['e-jugador']!.confianza;

describe('errores claros', () => {
  it('anotar un error claro lo suma al historial de quien decidió y baja su confianza, sea cual sea su puesto', () => {
    const m = conOtroMiembro(sinInduccion(base()), {});
    const r = anotarErrorClaro(m, 'p-otro', { enMs: T0, area: 'pedidos', sujeto: 'c1' });
    expect(contadorDe(historialDe(r, 'p-otro'), 'error', 'pedidos', 'c1')).toBe(1);
    expect(confianza(r, 'p-otro')).toBeLessThan(confianza(m, 'p-otro'));
    expect(confianza(r, G)).toBe(confianza(m, G)); // los demás no se enteran
  });

  it('al cauteloso un error le pesa más que al ambicioso', () => {
    const cauto = conOtroMiembro(sinInduccion(base()), { cautela: 1, ambicion: 0 });
    const osado = conOtroMiembro(sinInduccion(base()), { cautela: 0, ambicion: 1 });
    const baja = (m: DatosMundo) => confianza(m, 'p-otro') - confianza(anotarErrorClaro(m, 'p-otro', { enMs: T0, area: 'x' }), 'p-otro');
    expect(baja(cauto)).toBeGreaterThan(baja(osado));
  });

  it('en la primera sesión (inducción) no se anota nada', () => {
    const m = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', induccion: true }).mundo;
    expect(m.fase).toBe('induccion');
    expect(anotarErrorClaro(m, G, { enMs: T0, area: 'pedidos' })).toBe(m);
  });

  it('contradecir al dueño: pasarse del monto o aceptar cuando dijo que se le consulte siempre; no con "decide solo" ni sin instrucción', () => {
    expect(contradiceAlDueno({ pagoMaximoSinConsultar: 60_000 }, 80_000)).toBe(true);
    expect(contradiceAlDueno({ pagoMaximoSinConsultar: 60_000 }, 60_000)).toBe(false);
    expect(contradiceAlDueno({ autonomia: 'consulta-siempre' }, 1)).toBe(true);
    expect(contradiceAlDueno({ autonomia: 'decide-solo' }, 999_999)).toBe(false);
    expect(contradiceAlDueno({}, 999_999)).toBe(false);
  });

  it('la red de seguridad anota el error solo si el miembro se saltó una instrucción expresa', () => {
    const m = conInstruccion(sinInduccion(base()), G, { pagoMaximoSinConsultar: 60_000 });
    const pedido = (pago: number) => ({ pago, clienteId: 'c1' });
    expect(verificarAceptacion(m, G, pedido(50_000), T0)).toBe(m);
    const r = verificarAceptacion(m, G, pedido(80_000), T0);
    expect(contadorDe(historialDe(r, G), 'error', 'pedidos', 'c1')).toBe(1);
    expect(verificarAceptacion(sinInduccion(base()), G, pedido(80_000), T0)).toEqual(sinInduccion(base())); // sin instrucción, no hay error
  });

  it('también vale para un miembro que no es el gerente', () => {
    const m = conInstruccion(conOtroMiembro(sinInduccion(base()), {}), 'p-otro', { autonomia: 'consulta-siempre' });
    const r = verificarAceptacion(m, 'p-otro', { pago: 10_000, clienteId: 'c1' }, T0);
    expect(contadorDe(historialDe(r, 'p-otro'), 'error', 'pedidos')).toBe(1);
  });

  it('compromiso roto: se le anota a quien aceptó el pedido; si lo decidió el dueño, a nadie', () => {
    const m = sinInduccion(base());
    const r = anotarCompromisoRoto(m, { decididoPor: G, clienteId: 'c1' }, T0);
    expect(contadorDe(historialDe(r, G), 'error', 'pedidos', 'c1')).toBe(1);
    expect(anotarCompromisoRoto(m, { clienteId: 'c1' }, T0)).toBe(m);
  });
});
