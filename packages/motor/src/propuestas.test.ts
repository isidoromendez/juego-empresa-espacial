import { describe, expect, it } from 'vitest';
import { crearPartida } from './partida.js';
import { aplicarPropuestas } from './propuestas.js';

const n = () => crearPartida({ semilla: 1, ahoraMs: 0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const caja = (x: ReturnType<typeof n>) => x.mundo.empresas['e-jugador']!.finanzas.caja;

describe('propuestas validadas por el motor', () => {
  it('alguien sin autoridad no mueve la caja', () => {
    const r = aplicarPropuestas(n(), 'p-piloto', [{ tipo: 'gastar', monto: 5000, concepto: 'combustible' }]);
    expect(caja(r.nucleo)).toBe(150_000);
    expect(r.rechazadas[0]!.motivo).toMatch(/autoridad/);
    expect(r.aplicadas).toEqual([]);
  });

  it('un gasto de otra empresa (simulada) no sale de la caja del jugador', () => {
    const r = aplicarPropuestas(n(), 'p-selene', [{ tipo: 'gastar', monto: 5000, concepto: 'x' }]);
    expect(caja(r.nucleo)).toBe(150_000);
    expect(r.rechazadas[0]!.motivo).toMatch(/empresa del jugador/);
  });

  it('montos inválidos o por encima del límite se rechazan', () => {
    const base = n();
    const p0 = { ...base, mundo: { ...base.mundo, personas: { ...base.mundo.personas, 'p-piloto': { ...base.mundo.personas['p-piloto']!, puesto: 'Gerente de operaciones' } } } };
    for (const monto of [0, -5, 1.5, 10_001]) {
      const r = aplicarPropuestas(p0, 'p-piloto', [{ tipo: 'gastar', monto, concepto: 'x' }]);
      expect(caja(r.nucleo)).toBe(150_000);
      expect(r.rechazadas).toHaveLength(1);
    }
    const ok = aplicarPropuestas(p0, 'p-piloto', [{ tipo: 'gastar', monto: 4000, concepto: 'x' }]);
    expect(caja(ok.nucleo)).toBe(146_000);
    expect(ok.aplicadas).toHaveLength(1);
  });

  it('el ajuste de relación queda acotado a ±0,1', () => {
    const antes = n().mundo.personas['p-piloto']!.relaciones['e-jugador']!;
    const r = aplicarPropuestas(n(), 'p-piloto', [{ tipo: 'ajustar-relacion', confianza: 0.9 }]);
    const despues = r.nucleo.mundo.personas['p-piloto']!.relaciones['e-jugador']!;
    expect(despues.confianza - antes.confianza).toBeLessThanOrEqual(0.1 + 1e-9);
  });

  it('una persona que no existe se rechaza', () => {
    expect(aplicarPropuestas(n(), 'nadie', [{ tipo: 'gastar', monto: 1, concepto: 'x' }]).rechazadas).toHaveLength(1);
  });
});
