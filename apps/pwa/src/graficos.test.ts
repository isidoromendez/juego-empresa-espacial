import { describe, expect, it } from 'vitest';
import { agruparFlujos, contarHechos, dibujarLinea, estadoGeneral, etiquetaDeHecho, leerActividad, tendenciaDeCaja } from './graficos.js';

const DIA = 86_400_000;
const AHORA = Date.parse('2030-10-26T12:00:00Z');

describe('leer la actividad', () => {
  it('separa caja, flujo y hechos, por hora, y descarta lo que no tiene la forma', () => {
    const a = leerActividad([
      { tipo: 'caja', enMs: 200, caja: 50 },
      { tipo: 'caja', enMs: 100, caja: 40 },
      { tipo: 'flujo', enMs: 150, ingresos: 10, gastos: 3 },
      { tipo: 'hecho', enMs: 120, personaId: 'p-1', nombre: 'Sora', puesto: 'Asistente', que: 'acepto-pedido' },
      { tipo: 'hecho', enMs: 130, personaId: 'p-1' },
      { tipo: 'caja', caja: 5 },
      null,
      { tipo: 'rara', enMs: 1 },
    ]);
    expect(a.cajas.map((c) => c.enMs)).toEqual([100, 200]);
    expect(a.flujos).toHaveLength(1);
    expect(a.hechos).toHaveLength(1);
  });
});

describe('cómo viene la caja', () => {
  const puntos = [{ enMs: AHORA - 40 * DIA, caja: 1000 }, { enMs: AHORA - 10 * DIA, caja: 1100 }];
  it('compara con la de hace un mes', () => {
    expect(tendenciaDeCaja(puntos, 1500, AHORA)).toMatchObject({ tipo: 'sube', cambio: 500, porcentaje: 50 });
    expect(tendenciaDeCaja(puntos, 600, AHORA)).toMatchObject({ tipo: 'baja', cambio: -400 });
    expect(tendenciaDeCaja(puntos, 1005, AHORA).tipo).toBe('estable');
  });
  it('sin historia no dice nada', () => {
    expect(tendenciaDeCaja([], 1000, AHORA).tipo).toBe('sin-datos');
    expect(tendenciaDeCaja(puntos, null, AHORA).tipo).toBe('sin-datos');
  });
});

describe('el estado general', () => {
  const t = (tipo: 'sube' | 'baja' | 'estable' | 'sin-datos') => ({ tipo, cambio: 0, porcentaje: null });
  it('pesa primero cuánto alcanza la caja y después hacia dónde va', () => {
    expect(estadoGeneral(0.5, t('sube')).nivel).toBe('critico');
    expect(estadoGeneral(2, t('sube')).nivel).toBe('atencion');
    expect(estadoGeneral(6, t('baja')).nivel).toBe('atencion');
    expect(estadoGeneral(6, t('sube')).nivel).toBe('creciendo');
    expect(estadoGeneral(null, t('estable')).nivel).toBe('estable');
    expect(estadoGeneral(6, t('sin-datos')).detalle).toContain('historia');
  });
});

describe('ingresos y gastos', () => {
  it('con poca historia, por día; con mucha, por semana; la última cubeta es la actual', () => {
    const poco = agruparFlujos([{ enMs: AHORA - 2 * DIA + 1000, ingresos: 100, gastos: 10 }, { enMs: AHORA - 1000, ingresos: 5, gastos: 1 }], AHORA);
    expect(poco.paso).toBe('día');
    expect(poco.cubetas).toHaveLength(7);
    expect(poco.cubetas.at(-1)).toMatchObject({ ingresos: 5, gastos: 1 });
    expect(poco.cubetas.at(-2)).toMatchObject({ ingresos: 100, gastos: 10 });
    const mucho = agruparFlujos([{ enMs: AHORA - 60 * DIA, ingresos: 7, gastos: 0 }, { enMs: AHORA - 3 * DIA, ingresos: 9, gastos: 4 }], AHORA);
    expect(mucho.paso).toBe('semana');
    expect(mucho.cubetas).toHaveLength(8);
    expect(mucho.cubetas.at(-1)).toMatchObject({ ingresos: 9, gastos: 4 });
  });
  it('lo que quedó fuera de las cubetas no suma', () => {
    const r = agruparFlujos([{ enMs: AHORA - 400 * DIA, ingresos: 99, gastos: 99 }, { enMs: AHORA - 1000, ingresos: 1, gastos: 0 }], AHORA);
    expect(r.cubetas.reduce((t, c) => t + c.ingresos, 0)).toBe(1);
  });
});

describe('lo que hizo cada miembro', () => {
  it('cuenta por persona y por tipo, de más a menos', () => {
    const h = (personaId: string, nombre: string, que: string) => ({ enMs: 1, personaId, nombre, puesto: 'x', que });
    const r = contarHechos([h('a', 'Ana', 'acepto-pedido'), h('b', 'Beto', 'acepto-pedido'), h('b', 'Beto', 'acepto-pedido'), h('b', 'Beto', 'cargo-combustible')]);
    expect(r.map((x) => [x.nombre, x.total])).toEqual([['Beto', 3], ['Ana', 1]]);
    expect(r[0]!.porQue).toEqual([{ que: 'acepto-pedido', veces: 2 }, { que: 'cargo-combustible', veces: 1 }]);
  });
  it('las etiquetas conocidas tienen frase y las nuevas se leen igual', () => {
    expect(etiquetaDeHecho('acepto-pedido')).toBe('aceptó pedidos');
    expect(etiquetaDeHecho('hizo-algo-nuevo')).toBe('hizo algo nuevo');
  });
});

describe('dibujar la línea', () => {
  it('lleva la serie a coordenadas dentro del margen, con el valor más alto arriba', () => {
    const d = dibujarLinea([{ enMs: 0, caja: 100 }, { enMs: 50, caja: 300 }, { enMs: 100, caja: 200 }], 100, 300, 100, 10);
    expect(d.minimo).toBe(100);
    expect(d.maximo).toBe(300);
    expect(d.puntos[0]).toEqual({ x: 10, y: 90 });
    expect(d.puntos[1]).toEqual({ x: 150, y: 10 });
    expect(d.puntos[2]!.x).toBe(290);
  });
  it('una serie plana va al medio y una vacía no dibuja nada', () => {
    expect(dibujarLinea([{ enMs: 0, caja: 5 }, { enMs: 10, caja: 5 }], 10, 100, 100, 10).puntos.map((p) => p.y)).toEqual([50, 50]);
    expect(dibujarLinea([], 10, 100, 100, 10).puntos).toEqual([]);
  });
});
