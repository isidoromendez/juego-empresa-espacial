import { PRESTAMO_INICIAL, impuestoDe } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { crearPartida } from './motorDePrueba.js';
import { aplicarPropuestas } from './propuestas.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const n = () => crearPartida({ semilla: 1, ahoraMs: 0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const caja = (x: ReturnType<typeof n>) => x.mundo.empresas['e-jugador']!.finanzas.caja;

describe('propuestas validadas por el motor', () => {
  it('un gasto sobre el tope por propuesta no mueve la caja', () => {
    const r = aplicarPropuestas(n(), 'p-piloto', [{ tipo: 'gastar', monto: 50_000, concepto: 'combustible' }]);
    expect(caja(r.nucleo)).toBe(PRESTAMO_INICIAL);
    expect(r.rechazadas[0]!.motivo).toMatch(/tope/);
    expect(r.aplicadas).toEqual([]);
  });

  it('un gasto de otra empresa (simulada) no sale de la caja del jugador', () => {
    const r = aplicarPropuestas(n(), 'p-selene', [{ tipo: 'gastar', monto: 5000, concepto: 'x' }]);
    expect(caja(r.nucleo)).toBe(PRESTAMO_INICIAL);
    expect(r.rechazadas[0]!.motivo).toMatch(/empresa del jugador/);
  });

  it('montos inválidos o por encima del límite se rechazan', () => {
    const base = n();
    const p0 = { ...base, mundo: { ...base.mundo, personas: { ...base.mundo.personas, 'p-piloto': { ...base.mundo.personas['p-piloto']!, puesto: 'Gerente de operaciones' } } } };
    for (const monto of [0, -5, 1.5, 10_001]) {
      const r = aplicarPropuestas(p0, 'p-piloto', [{ tipo: 'gastar', monto, concepto: 'x' }]);
      expect(caja(r.nucleo)).toBe(PRESTAMO_INICIAL);
      expect(r.rechazadas).toHaveLength(1);
    }
    const ok = aplicarPropuestas(p0, 'p-piloto', [{ tipo: 'gastar', monto: 4000, concepto: 'x' }]);
    expect(caja(ok.nucleo)).toBe(PRESTAMO_INICIAL - 4000 - impuestoDe(4000, 0.1));
    expect(ok.aplicadas).toHaveLength(1);
  });

  it('una persona que no existe se rechaza', () => {
    expect(aplicarPropuestas(n(), 'nadie', [{ tipo: 'gastar', monto: 1, concepto: 'x' }]).rechazadas).toHaveLength(1);
  });
});
