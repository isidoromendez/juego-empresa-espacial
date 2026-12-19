import { describe, expect, it } from 'vitest';
import { enteroEntre, nuevoAzar, siguiente } from './azar.js';

describe('azar con semilla', () => {
  it('es reproducible: misma semilla, misma secuencia', () => {
    const secuencia = (semilla: number) => {
      let a = nuevoAzar(semilla);
      const out: number[] = [];
      for (let i = 0; i < 20; i++) {
        const s = siguiente(a);
        out.push(s.valor);
        a = s.azar;
      }
      return out;
    };
    expect(secuencia(42)).toEqual(secuencia(42));
    expect(secuencia(42)).not.toEqual(secuencia(43));
  });

  it('no muta el estado y el contador avanza de a uno', () => {
    const a = nuevoAzar(7);
    const s = siguiente(a);
    expect(a.contador).toBe(0);
    expect(s.azar.contador).toBe(1);
    expect(siguiente(a).valor).toBe(s.valor);
  });

  it('retomar desde el contador guardado continúa la misma secuencia', () => {
    let a = nuevoAzar(99);
    for (let i = 0; i < 5; i++) a = siguiente(a).azar;
    const guardado = JSON.parse(JSON.stringify(a)) as typeof a;
    expect(siguiente(guardado).valor).toBe(siguiente(a).valor);
  });

  it('los valores caen en [0, 1) y se reparten parejo', () => {
    let a = nuevoAzar(2026);
    const cubos = new Array<number>(10).fill(0);
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const s = siguiente(a);
      expect(s.valor).toBeGreaterThanOrEqual(0);
      expect(s.valor).toBeLessThan(1);
      cubos[Math.floor(s.valor * 10)]!++;
      a = s.azar;
    }
    for (const c of cubos) expect(Math.abs(c - n / 10)).toBeLessThan(n * 0.02);
  });

  it('enteroEntre incluye ambos extremos y respeta el rango', () => {
    let a = nuevoAzar(5);
    const vistos = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const s = enteroEntre(a, 1, 6);
      vistos.add(s.valor);
      a = s.azar;
    }
    expect([...vistos].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('rechaza semillas y rangos inválidos', () => {
    expect(() => nuevoAzar(1.5)).toThrow(RangeError);
    expect(() => enteroEntre(nuevoAzar(1), 3, 2)).toThrow(RangeError);
    expect(() => enteroEntre(nuevoAzar(1), 0.5, 2)).toThrow(RangeError);
  });
});
