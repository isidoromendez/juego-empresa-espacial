import { describe, expect, it } from 'vitest';
import { agendar } from './agenda.js';
import { VERSION_NUCLEO, crearNucleoVacio, guardable, migrar, nuevaEmpresa, type Migracion } from './nucleo.js';

const T0 = Date.parse('2026-12-12T00:00:00Z');

function conDatos() {
  let n = crearNucleoVacio(7, T0);
  n = { ...n, mundo: { ...n.mundo, empresas: { e1: nuevaEmpresa('e1', 'Transportes Lunares', 'logística', 'u1') } } };
  return agendar(n, [{ en: T0 + 1000, tipo: 'cierre' }]);
}

describe('núcleo', () => {
  it('un núcleo nuevo arranca vacío, en el reloj y con la semilla dados', () => {
    const n = crearNucleoVacio(42, T0);
    expect(n.avanzadoHasta).toBe(T0);
    expect(n.azar).toEqual({ semilla: 42, contador: 0 });
    expect(n.agenda).toEqual([]);
    expect(n.mundo.contadorMatriculas).toBe(0);
  });

  it('viaja por JSON (como en Firestore) y migrar devuelve lo mismo', () => {
    const n = conDatos();
    const idaYVuelta = JSON.parse(JSON.stringify(guardable(n))) as unknown;
    expect(migrar(idaYVuelta)).toEqual(n);
  });

  it('migra en cadena sin perder datos: v0 → v1 → v2', () => {
    const migraciones: Record<number, Migracion> = {
      0: (d) => ({ ...d, nucleo: { ...(d['nucleo'] as object), renombrada: true } }),
      1: (d) => ({ ...d, nucleo: { ...(d['nucleo'] as object), segunda: 2 } }),
    };
    const n = conDatos();
    const viejo = { version: 0, nucleo: n };
    const r = migrar(viejo, migraciones, 2) as unknown as Record<string, unknown>;
    expect(r['renombrada']).toBe(true);
    expect(r['segunda']).toBe(2);
    expect(r['mundo']).toEqual(n.mundo);
    expect(r['agenda']).toEqual(n.agenda);
  });

  it('rechaza lo que no entiende', () => {
    expect(() => migrar(null)).toThrow(TypeError);
    expect(() => migrar([])).toThrow(TypeError);
    expect(() => migrar({ nucleo: {} })).toThrow(/versión/);
    expect(() => migrar({ version: 1.5, nucleo: {} })).toThrow(/versión/);
    expect(() => migrar({ version: VERSION_NUCLEO + 1, nucleo: {} })).toThrow(RangeError);
    expect(() => migrar({ version: 0, nucleo: {} })).toThrow(/migración/);
    expect(() => migrar({ version: VERSION_NUCLEO, nucleo: { mundo: {} } })).toThrow(/incompleto/);
  });
});

describe('migración v1 → v2', () => {
  it('mueve a Selene a la Luna y no toca lo demás', () => {
    const v1 = {
      version: 1,
      nucleo: {
        mundo: { personas: { 'p-selene': { id: 'p-selene', ubicacion: { tipo: 'tierra', latitudGrados: 5.2, longitudGrados: -52.8 } }, otra: { id: 'otra' } } },
        agenda: [],
      },
    };
    const n = migrar(v1) as unknown as { mundo: { personas: Record<string, { ubicacion?: { tipo: string } }> } };
    expect(n.mundo.personas['p-selene']!.ubicacion!.tipo).toBe('luna');
    expect(n.mundo.personas['otra']).toEqual({ id: 'otra' });
  });
});
