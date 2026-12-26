import { describe, expect, it } from 'vitest';
import type { FisicaDeActivo } from '@light-delay/contrato';
import { DELTA_V_SUPERFICIE_ORBITA_MS, calcularSalida, mejorSalida, presupuestoDeVuelo } from './vuelo.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const DIA = 86_400_000;
const orbita = { cuerpo: 'tierra', nivel: 'orbita' } as const;
const orbitaLunar = { cuerpo: 'luna', nivel: 'orbita' } as const;
const nave: FisicaDeActivo = { serie: 'Remolcador', capacidades: ['propulsion', 'bodega', 'tanque'], masaSecaKg: 9_000, empujeN: 40_000, ispS: 380, tanqueKg: 30_000, bodegaKg: 3_000, combustibleKg: 20_000, condicion: 0.8 };
const lanzador: FisicaDeActivo = { ...nave, serie: 'Lanzador', capacidades: ['propulsion', 'bodega', 'tanque', 'aterrizar'], masaSecaKg: 30_000, tanqueKg: 500_000, combustibleKg: 500_000, bodegaKg: 6_000 };

describe('modelo de vuelo único', () => {
  it('de órbita a órbita lunar solo cuesta la transferencia', () => {
    const p = presupuestoDeVuelo(orbita, orbitaLunar, T0);
    expect(p.tramos.map((t) => t.nombre)).toEqual(['transferencia']);
    expect(p.deltaVTotalMs).toBeGreaterThan(3_000);
    expect(p.llegadaMs).toBeGreaterThan(T0 + DIA);
  });
  it('salir de la superficie suma la subida y bajar a la superficie suma la bajada', () => {
    expect(presupuestoDeVuelo({ cuerpo: 'tierra', nivel: 'superficie' }, orbita, T0).deltaVTotalMs).toBe(DELTA_V_SUPERFICIE_ORBITA_MS.tierra);
    const completo = presupuestoDeVuelo({ cuerpo: 'tierra', nivel: 'superficie' }, { cuerpo: 'luna', nivel: 'superficie' }, T0);
    expect(completo.tramos.map((t) => t.nombre)).toEqual(['subida', 'transferencia', 'bajada']);
    expect(completo.exige).toEqual(['aterrizar']);
  });
  it('subir desde la Tierra cuesta mucho más que desde la Luna', () => {
    expect(DELTA_V_SUPERFICIE_ORBITA_MS.tierra).toBeGreaterThan(4 * DELTA_V_SUPERFICIE_ORBITA_MS.luna);
  });
  it('una nave orbital no puede tocar una superficie, un lanzador sí', () => {
    const sub = calcularSalida({ fisica: nave, origen: { cuerpo: 'luna', nivel: 'superficie' }, destino: orbitaLunar, salidaMs: T0, cargaKg: 0 });
    expect(sub.factible).toBe(false);
    expect(sub.motivo).toMatch(/aterrizar/);
    expect(calcularSalida({ fisica: lanzador, origen: { cuerpo: 'tierra', nivel: 'superficie' }, destino: orbita, salidaMs: T0, cargaKg: 2_000 }).factible).toBe(true);
  });
  it('si falta combustible lo dice con cuánto falta, y con más carga hace falta más', () => {
    const vacia = { ...nave, combustibleKg: 1_000 };
    const c = calcularSalida({ fisica: vacia, origen: orbita, destino: orbitaLunar, salidaMs: T0, cargaKg: 0 });
    expect(c.factible).toBe(false);
    expect(c.faltanteKg).toBe(c.combustibleNecesarioKg - 1_000);
    const cargada = calcularSalida({ fisica: nave, origen: orbita, destino: orbitaLunar, salidaMs: T0, cargaKg: 3_000 });
    const liviana = calcularSalida({ fisica: nave, origen: orbita, destino: orbitaLunar, salidaMs: T0, cargaKg: 0 });
    expect(cargada.combustibleNecesarioKg).toBeGreaterThan(liviana.combustibleNecesarioKg);
  });
  it('la carga que no entra en la bodega no se acepta', () => {
    expect(calcularSalida({ fisica: nave, origen: orbita, destino: orbitaLunar, salidaMs: T0, cargaKg: 9_000 }).motivo).toMatch(/bodega/);
  });
  it('salir en otro momento cambia el delta V: hay un mejor momento en el mes', () => {
    const a = { fisica: nave, origen: orbita, destino: orbitaLunar, cargaKg: 0 } as const;
    const mejor = mejorSalida({ ...a, desdeMs: T0, hastaMs: T0 + 28 * DIA });
    const todos = Array.from({ length: 28 }, (_, i) => calcularSalida({ ...a, salidaMs: T0 + i * DIA }).deltaVMs);
    expect(mejor.deltaVMs).toBeLessThanOrEqual(Math.min(...todos));
    expect(Math.max(...todos)).toBeGreaterThan(mejor.deltaVMs);
  });
});
