import { describe, expect, it } from 'vitest';
import { nuevoAzar } from '@light-delay/comun';
import {
  AJUSTE_MAXIMO_DE_RELACION,
  DEFECTOS,
  RELACION_INICIAL,
  ajustarRelacion,
  decisionPorDefecto,
  describirRelacion,
  generarDefectos,
  generarRasgos,
  siguienteMatricula,
  type Opcion,
  type Rasgos,
} from './personas.js';

const base: Rasgos = { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5 };

const opciones: readonly Opcion[] = [
  { id: 'seguro', riesgo: 0.1, costo: 0.4, ganancia: 0.3, cuidado: 0.5 },
  { id: 'audaz', riesgo: 0.9, costo: 0.4, ganancia: 0.8, cuidado: 0.3 },
  { id: 'humano', riesgo: 0.3, costo: 0.7, ganancia: 0.2, cuidado: 0.95 },
  { id: 'barato', riesgo: 0.5, costo: 0.05, ganancia: 0.4, cuidado: 0.2 },
];

describe('decisión por defecto', () => {
  it('cambia con la personalidad', () => {
    expect(decisionPorDefecto({ cautela: 1, ambicion: 0, empatia: 0, disciplina: 0 }, opciones)).toBe('seguro');
    expect(decisionPorDefecto({ cautela: 0, ambicion: 1, empatia: 0, disciplina: 0 }, opciones)).toBe('audaz');
    expect(decisionPorDefecto({ cautela: 0.5, ambicion: 0, empatia: 1, disciplina: 0 }, opciones)).toBe('humano');
    expect(decisionPorDefecto({ cautela: 0.5, ambicion: 0, empatia: 0, disciplina: 1 }, opciones)).toBe('barato');
  });

  it('un defecto temerario lo vuelve más audaz que el mismo perfil sin defecto', () => {
    const prudente: Rasgos = { cautela: 0.7, ambicion: 0.7, empatia: 0.2, disciplina: 0.2 };
    expect(decisionPorDefecto(prudente, opciones)).toBe('seguro');
    expect(decisionPorDefecto(prudente, opciones, ['temerario'])).toBe('audaz');
  });

  it('es determinístico, desempata por el orden y exige opciones', () => {
    const iguales: Opcion[] = [
      { id: 'a', riesgo: 0.5, costo: 0.5, ganancia: 0.5, cuidado: 0.5 },
      { id: 'b', riesgo: 0.5, costo: 0.5, ganancia: 0.5, cuidado: 0.5 },
    ];
    expect(decisionPorDefecto(base, iguales)).toBe('a');
    expect(decisionPorDefecto(base, opciones)).toBe(decisionPorDefecto(base, opciones));
    expect(() => decisionPorDefecto(base, [])).toThrow(RangeError);
  });
});

describe('rasgos y defectos', () => {
  it('se sortean con la semilla: reproducibles, en rango y avanzando el azar', () => {
    const a = generarRasgos(nuevoAzar(7));
    expect(generarRasgos(nuevoAzar(7))).toEqual(a);
    expect(a.azar.contador).toBe(4);
    for (const v of Object.values(a.rasgos)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(generarRasgos(nuevoAzar(8)).rasgos).not.toEqual(a.rasgos);
  });

  it('los defectos salen del catálogo, sin repetir, con 0, 1 o 2 y reparto cercano al previsto', () => {
    const cuenta = [0, 0, 0];
    let azar = nuevoAzar(2026);
    for (let i = 0; i < 4000; i++) {
      const r = generarDefectos(azar);
      azar = r.azar;
      expect(new Set(r.defectos).size).toBe(r.defectos.length);
      for (const d of r.defectos) expect(DEFECTOS).toContain(d);
      cuenta[r.defectos.length]!++;
    }
    expect(Math.abs(cuenta[0]! / 4000 - 0.35)).toBeLessThan(0.04);
    expect(Math.abs(cuenta[1]! / 4000 - 0.5)).toBeLessThan(0.04);
    expect(Math.abs(cuenta[2]! / 4000 - 0.15)).toBeLessThan(0.04);
  });
});

describe('relación', () => {
  it('cada ajuste está acotado a ±0,1 por valor y los totales a sus rangos', () => {
    const r = ajustarRelacion(RELACION_INICIAL, { confianza: 5, lealtad: -5, roces: 0.05 });
    expect(r.confianza).toBeCloseTo(AJUSTE_MAXIMO_DE_RELACION, 10);
    expect(r.lealtad).toBeCloseTo(0.2, 10);
    expect(r.roces).toBeCloseTo(0.05, 10);
    let x = RELACION_INICIAL;
    for (let i = 0; i < 50; i++) x = ajustarRelacion(x, { confianza: -1, lealtad: 1, roces: 1 });
    expect(x).toEqual({ confianza: -1, lealtad: 1, roces: 1 });
  });

  it('se cuenta en palabras, sin números', () => {
    const frases = describirRelacion({ confianza: -0.7, lealtad: 0.1, roces: 0.7 });
    expect(frases).toEqual(['desconfía de vos', 'podría irse si le sale algo mejor', 'hay roces que no se resolvieron']);
    expect(describirRelacion({ confianza: 0.8, lealtad: 0.8, roces: 0 })).toEqual(['confía en vos', 'se siente parte de la empresa']);
    expect(describirRelacion(RELACION_INICIAL)).toEqual(['todavía no te conoce bien']);
    for (const f of describirRelacion({ confianza: 0.3, lealtad: 0.5, roces: 0.4 })) expect(f).not.toMatch(/\d/);
  });
});

describe('matrículas', () => {
  it('formato registro–tipo–número con contador único por mundo', () => {
    expect(siguienteMatricula(203, 'LN', 'CG')).toEqual({ matricula: 'LN-CG-0204', contador: 204 });
    const a = siguienteMatricula(0, 'TR', 'CG');
    const b = siguienteMatricula(a.contador, 'LN', 'TX');
    expect([a.matricula, b.matricula]).toEqual(['TR-CG-0001', 'LN-TX-0002']);
  });

  it('valida el formato y el límite', () => {
    expect(() => siguienteMatricula(0, 'ln', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(0, 'LNA', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(-1, 'LN', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(9999, 'LN', 'CG')).toThrow(RangeError);
    expect(siguienteMatricula(9998, 'LN', 'CG').matricula).toBe('LN-CG-9999');
  });
});
