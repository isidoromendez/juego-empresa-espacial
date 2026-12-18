import { describe, expect, it } from 'vitest';
import { type DatoDeMemoria, type MemoriaDeMiembro } from './memoria.js';
import { FAMILIAS, LIMITE_DURO_DE_UMBRAL, MAX_FAMILIAS, VIGENCIA_MAXIMA_MS, datoDePostura, efectosDePosturas, errorDePostura, idDePostura } from './posturas.js';

const T0 = Date.parse('2026-12-18T12:00:00Z');
const mem = (...datos: DatoDeMemoria[]): MemoriaDeMiembro => ({ personaId: 'p-1', datos });
const postura = (estructura: Record<string, string | number>, ahora = T0): DatoDeMemoria => {
  const d = datoDePostura({ familia: 'pedidos', ...estructura }, 'lo concluyó', ahora);
  if (typeof d === 'string') throw new Error(d);
  return d;
};
const caso = { cliente: 'e-selene', ruta: 'tierra-luna', pago: 40_000 };

describe('las posturas', () => {
  it('el catálogo de familias es chico y cerrado', () => {
    expect(Object.keys(FAMILIAS).length).toBeLessThanOrEqual(MAX_FAMILIAS);
  });

  it('una postura que no cambia nada, o que usa claves que no existen, no vale', () => {
    expect(errorDePostura({ familia: 'pedidos', 'cuando.cliente': 'e-selene' })).toMatch(/cambiar algo/);
    expect(errorDePostura({ familia: 'pedidos', 'hace.invento': 1 })).toMatch(/No existe la clave/);
    expect(errorDePostura({ familia: 'inexistente', 'hace.nivel': 'consultar' })).toMatch(/familia/);
    expect(errorDePostura({ familia: 'pedidos', 'hace.nivel': 'regalar' })).toMatch(/hace.nivel/);
    expect(errorDePostura({ familia: 'pedidos', 'hace.prioridad': 'emergencia' })).toMatch(/hace.prioridad/); // una postura no escala a emergencia
  });

  it('el umbral de monto nunca pasa el límite duro, diga lo que diga quien lo propone', () => {
    expect(errorDePostura({ familia: 'pedidos', 'hace.umbral': LIMITE_DURO_DE_UMBRAL })).toBeNull();
    expect(errorDePostura({ familia: 'pedidos', 'hace.umbral': LIMITE_DURO_DE_UMBRAL + 1 })).not.toBeNull();
    expect(errorDePostura({ familia: 'pedidos', 'hace.umbral': Number.NaN })).not.toBeNull();
    expect(errorDePostura({ familia: 'pedidos', 'hace.umbral': -5 })).not.toBeNull();
  });

  it('el dato dice de dónde salió (el miembro), vence y su id sale de a qué se aplica', () => {
    const d = postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' });
    expect(d).toMatchObject({ clase: 'postura', origen: 'miembro', desdeMs: T0 });
    expect(d.venceMs).toBeGreaterThan(T0);
    expect(d.id).toBe(idDePostura({ familia: 'pedidos', 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }));
    // La misma condición con otra acción tiene el mismo id: se corrige en vez de acumular.
    expect(postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'aceptar-solo' }).id).toBe(d.id);
    expect(postura({ 'cuando.cliente': 'e-otro', 'hace.nivel': 'consultar' }).id).not.toBe(d.id);
  });

  it('la vigencia se acota: no vence antes de una hora ni después de 90 días', () => {
    const largo = datoDePostura({ familia: 'pedidos', 'hace.nivel': 'consultar' }, 'x', T0, 10 * VIGENCIA_MAXIMA_MS) as DatoDeMemoria;
    const corto = datoDePostura({ familia: 'pedidos', 'hace.nivel': 'consultar' }, 'x', T0, 1) as DatoDeMemoria;
    expect(largo.venceMs! - T0).toBe(VIGENCIA_MAXIMA_MS);
    expect(corto.venceMs! - T0).toBe(3_600_000);
  });

  it('se aplica solo si el caso cumple las condiciones', () => {
    const m = mem(postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }));
    expect(efectosDePosturas(m, 'pedidos', caso, T0 + 1)).toEqual({ 'hace.nivel': 'consultar' });
    expect(efectosDePosturas(m, 'pedidos', { ...caso, cliente: 'e-otro' }, T0 + 1)).toEqual({});
    const rango = mem(postura({ 'cuando.pagoDesde': 50_000, 'hace.nivel': 'consultar' }), postura({ 'cuando.pagoHasta': 20_000, 'hace.nivel': 'aceptar-solo' }));
    expect(efectosDePosturas(rango, 'pedidos', { ...caso, pago: 60_000 }, T0 + 1)).toEqual({ 'hace.nivel': 'consultar' });
    expect(efectosDePosturas(rango, 'pedidos', { ...caso, pago: 10_000 }, T0 + 1)).toEqual({ 'hace.nivel': 'aceptar-solo' });
    expect(efectosDePosturas(rango, 'pedidos', { ...caso, pago: 30_000 }, T0 + 1)).toEqual({});
  });

  it('una vencida no se aplica, y una recién escrita tampoco antes de valer', () => {
    const d = postura({ 'hace.nivel': 'consultar' });
    expect(efectosDePosturas(mem(d), 'pedidos', caso, d.venceMs! + 1)).toEqual({});
    expect(efectosDePosturas(mem(d), 'pedidos', caso, T0 - 1)).toEqual({});
  });

  it('gana la más específica, aunque sea menos prudente', () => {
    const m = mem(postura({ 'hace.nivel': 'consultar' }), postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'aceptar-solo' }));
    expect(efectosDePosturas(m, 'pedidos', caso, T0 + 1)['hace.nivel']).toBe('aceptar-solo');
    expect(efectosDePosturas(m, 'pedidos', { ...caso, cliente: 'e-otro' }, T0 + 1)['hace.nivel']).toBe('consultar');
  });

  it('si empatan en especificidad, gana la más prudente (consultar; el umbral menor)', () => {
    const a = mem(postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'aceptar-solo' }), postura({ 'cuando.ruta': 'tierra-luna', 'hace.nivel': 'consultar' }));
    expect(efectosDePosturas(a, 'pedidos', caso, T0 + 1)['hace.nivel']).toBe('consultar');
    const b = mem(postura({ 'cuando.cliente': 'e-selene', 'hace.umbral': 60_000 }), postura({ 'cuando.ruta': 'tierra-luna', 'hace.umbral': 30_000 }));
    expect(efectosDePosturas(b, 'pedidos', caso, T0 + 1)['hace.umbral']).toBe(30_000);
  });

  it('cada acción se resuelve por separado', () => {
    const m = mem(postura({ 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }), postura({ 'hace.prioridad': 'urgente' }));
    expect(efectosDePosturas(m, 'pedidos', caso, T0 + 1)).toEqual({ 'hace.nivel': 'consultar', 'hace.prioridad': 'urgente' });
  });

  it('ignora lo que no es una postura válida de esa familia, aunque esté en la memoria', () => {
    const roto: DatoDeMemoria = { id: 'x', clase: 'postura', texto: 't', estructura: { familia: 'pedidos', 'hace.nivel': 'regalar' }, origen: 'miembro', desdeMs: T0 };
    const otraClase: DatoDeMemoria = { ...postura({ 'hace.nivel': 'consultar' }), clase: 'recuerdo' };
    expect(efectosDePosturas(mem(roto, otraClase), 'pedidos', caso, T0 + 1)).toEqual({});
    expect(efectosDePosturas(mem(postura({ 'hace.nivel': 'consultar' })), 'familia-que-no-existe', caso, T0 + 1)).toEqual({});
  });
});
