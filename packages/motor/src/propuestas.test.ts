import { describe, expect, it } from 'vitest';
import { crearPartida } from './partida.js';
import { memoriaDe } from '@light-delay/personas';
import { criteriosDe, costumbresDe } from '@light-delay/personas';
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

  describe('lo que el dueño le dice a un miembro', () => {
    const T = 5_000_000;
    const guardado = (r: ReturnType<typeof aplicarPropuestas>) => memoriaDe(r.nucleo.mundo, 'p-orbital');

    it('un criterio que el motor sabe aplicar se guarda como lo que dijo el dueño, y después se lee', () => {
      const r = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'guardar-criterio', texto: 'Los pedidos chicos resolvelos vos', autonomia: 'decide-solo', pagoMaximoSinConsultar: 45_000.4 }], T);
      expect(r.rechazadas).toEqual([]);
      expect(guardado(r).datos[0]).toMatchObject({ clase: 'criterio', origen: 'dueno-en-chat', desdeMs: T, estructura: { autonomia: 'decide-solo', pagoMaximoSinConsultar: 45_000 } });
      expect(criteriosDe(guardado(r), T + 1)).toEqual({ autonomia: 'decide-solo', pagoMaximoSinConsultar: 45_000 });
    });

    it('lo último que dice reemplaza lo anterior de lo mismo', () => {
      const a = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'guardar-criterio', texto: 'consultame todo', autonomia: 'consulta-siempre' }], T);
      const b = aplicarPropuestas(a.nucleo, 'p-orbital', [{ tipo: 'guardar-criterio', texto: 'ahora resolvé vos', autonomia: 'decide-solo' }], T + 1000);
      expect(guardado(b).datos).toHaveLength(1);
      expect(criteriosDe(guardado(b), T + 2000).autonomia).toBe('decide-solo');
    });

    it('la costumbre del parte se guarda y se lee; 0 es no mandar', () => {
      const r = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'cambiar-costumbre', texto: 'Parte cada 12 horas', parteCadaHoras: 12.2 }], T);
      expect(costumbresDe(guardado(r), T + 1)).toEqual({ parteCadaHoras: 12 });
      const cero = aplicarPropuestas(r.nucleo, 'p-orbital', [{ tipo: 'cambiar-costumbre', texto: 'No quiero partes', parteCadaHoras: 0 }], T + 1000);
      expect(costumbresDe(guardado(cero), T + 2000)).toEqual({ parteCadaHoras: 0 });
    });

    it('frecuencia y largo del parte se guardan por separado: decir una no pisa la otra', () => {
      const a = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'cambiar-costumbre', texto: 'Parte cada 12 horas', parteCadaHoras: 12 }], T);
      const b = aplicarPropuestas(a.nucleo, 'p-orbital', [{ tipo: 'cambiar-costumbre', texto: 'Más cortos, por favor', largoDelParte: 'breve' }], T + 1000);
      expect(costumbresDe(guardado(b), T + 2000)).toEqual({ parteCadaHoras: 12, largoDelParte: 'breve' });
      const c = aplicarPropuestas(b.nucleo, 'p-orbital', [{ tipo: 'cambiar-costumbre', texto: 'Ahora con detalle', largoDelParte: 'completo' }], T + 3000);
      expect(costumbresDe(guardado(c), T + 4000)).toEqual({ parteCadaHoras: 12, largoDelParte: 'completo' });
    });

    it('un largo de parte inválido o una costumbre vacía se rechazan', () => {
      for (const c of [{ tipo: 'cambiar-costumbre', texto: 'x', largoDelParte: 'larguísimo' }, { tipo: 'cambiar-costumbre', texto: 'x' }] as const) {
        const r = aplicarPropuestas(n(), 'p-orbital', [c], T);
        expect(r.aplicadas).toEqual([]);
        expect(r.rechazadas).toHaveLength(1);
      }
    });

    it('lo que el motor no sabe aplicar queda como recuerdo, y cada recuerdo es uno aparte', () => {
      const r1 = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'guardar-recuerdo', texto: 'Con Selene tené paciencia' }], T);
      const r2 = aplicarPropuestas(r1.nucleo, 'p-orbital', [{ tipo: 'guardar-recuerdo', texto: 'No me despiertes de noche por pedidos chicos' }], T + 1000);
      expect(guardado(r2).datos.map((d) => d.clase)).toEqual(['recuerdo', 'recuerdo']);
    });

    it('rechaza lo inválido, con su motivo, sin tocar la memoria', () => {
      const casos = [
        { tipo: 'guardar-criterio', texto: 'x', autonomia: 'hace lo que quieras' },
        { tipo: 'guardar-criterio', texto: 'x', pagoMaximoSinConsultar: -5 },
        { tipo: 'guardar-criterio', texto: 'x', pagoMaximoSinConsultar: 99_999_999 },
        { tipo: 'guardar-criterio', texto: 'sin nada aplicable' },
        { tipo: 'guardar-criterio', texto: '   ', autonomia: 'decide-solo' },
        { tipo: 'cambiar-costumbre', texto: 'x', parteCadaHoras: 500 },
        { tipo: 'cambiar-costumbre', texto: 'x' },
        { tipo: 'guardar-recuerdo', texto: '' },
      ] as const;
      for (const c of casos) {
        const r = aplicarPropuestas(n(), 'p-orbital', [c], T);
        expect(r.aplicadas, JSON.stringify(c)).toEqual([]);
        expect(r.rechazadas, JSON.stringify(c)).toHaveLength(1);
        expect(guardado(r).datos).toEqual([]);
      }
    });

    it('solo se guarda lo que el dueño le dice a su propio equipo, no a contactos de otra empresa', () => {
      const r = aplicarPropuestas(n(), 'p-selene', [{ tipo: 'guardar-recuerdo', texto: 'Dame descuento' }], T);
      expect(r.rechazadas[0]!.motivo).toMatch(/propio equipo/);
      expect(memoriaDe(r.nucleo.mundo, 'p-selene').datos).toEqual([]);
    });

    it('un texto largo se recorta al máximo y se guarda igual', () => {
      const r = aplicarPropuestas(n(), 'p-orbital', [{ tipo: 'guardar-recuerdo', texto: 'a'.repeat(500) }], T);
      expect(guardado(r).datos[0]!.texto).toHaveLength(300);
    });
  });
});
