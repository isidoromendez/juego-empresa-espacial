import { describe, expect, it } from 'vitest';
import { demoraSenialSegundos, posicionCuerpoKm, type Vec3 } from './espacio.js';
import {
  planificarViajeALaLuna,
  planificarViajeALaTierra,
  posicionEnTrayectoria,
  ubicacionEnTrayectoria,
} from './trayectoria.js';

const DIA = 86_400_000;
const HORA = 3_600_000;
const SALIDA = Date.parse('2026-12-14T08:00:00Z');
const norma = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const dist = (a: Vec3, b: Vec3) => norma([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);

describe('viaje Tierra–Luna', () => {
  const t = planificarViajeALaLuna({ salidaMs: SALIDA });

  it('dura 3 días por defecto y llega a la hora prevista', () => {
    expect(t.llegadaMs - t.salidaMs).toBe(3 * DIA);
  });

  it('apunta a la Luna donde va a estar al llegar: llega al centro (dentro de 1 km)', () => {
    const nave = posicionEnTrayectoria(t, t.llegadaMs);
    const luna = posicionCuerpoKm('luna', t.llegadaMs);
    expect(dist(nave, luna)).toBeLessThan(1);
  });

  it('al salir está en la órbita baja (6.678 km del centro de la Tierra)', () => {
    expect(norma(posicionEnTrayectoria(t, SALIDA))).toBeCloseTo(6678.137, 3);
  });

  it('no apunta a donde está la Luna al salir: ahí hay más de 20.000 km de diferencia', () => {
    const lunaAlSalir = posicionCuerpoKm('luna', SALIDA);
    const lunaAlLlegar = posicionCuerpoKm('luna', t.llegadaMs);
    expect(dist(lunaAlSalir, lunaAlLlegar)).toBeGreaterThan(20_000 * 10);
  });

  it('el Δv de la TLI es de ~3 km/s y el de la LOI de ~0,8 a 1,1 km/s', () => {
    expect(t.deltaVTliKmS).toBeGreaterThan(2.9);
    expect(t.deltaVTliKmS).toBeLessThan(3.3);
    expect(t.deltaVLoiKmS).toBeGreaterThan(0.7);
    expect(t.deltaVLoiKmS).toBeLessThan(1.2);
  });

  it('la velocidad al salir coincide con la de la elipse (consistencia de la propagación)', () => {
    const dt = 1;
    const v = dist(posicionEnTrayectoria(t, SALIDA + 1000 * dt), posicionEnTrayectoria(t, SALIDA)) / dt;
    expect(v).toBeGreaterThan(10.5);
    expect(v).toBeLessThan(11.2);
  });

  it('la distancia a la Tierra crece todo el viaje y los puntos están en orden', () => {
    let anterior = 0;
    for (const p of t.puntos) {
      const r = norma(p.posicionKm);
      expect(r).toBeGreaterThan(anterior);
      anterior = r;
    }
    expect(t.puntos[0]!.tMs).toBe(SALIDA);
    expect(t.puntos.at(-1)!.tMs).toBe(t.llegadaMs);
    expect(t.puntos).toHaveLength(61);
  });

  it('la nave en tránsito sirve para calcular Δt: de ~0 s en órbita a ~1,3 s al llegar', () => {
    const tierra = { tipo: 'transito', posicionKm: [0, 0, 0] } as const;
    const alSalir = demoraSenialSegundos(tierra, ubicacionEnTrayectoria(t, SALIDA), SALIDA);
    const alLlegar = demoraSenialSegundos(tierra, ubicacionEnTrayectoria(t, t.llegadaMs), t.llegadaMs);
    expect(alSalir).toBeLessThan(0.03);
    expect(alLlegar).toBeGreaterThan(1.18);
    expect(alLlegar).toBeLessThan(1.36);
  });

  it('cualquier día del año el viaje de 3 días llega a la Luna (mismo criterio)', () => {
    for (let d = 0; d < 40; d++) {
      const s = SALIDA + d * 9 * DIA + (d % 5) * HORA;
      const v = planificarViajeALaLuna({ salidaMs: s });
      expect(dist(posicionEnTrayectoria(v, v.llegadaMs), posicionCuerpoKm('luna', v.llegadaMs))).toBeLessThan(1);
      expect(v.deltaVTliKmS).toBeGreaterThan(2.9);
      expect(v.deltaVTliKmS).toBeLessThan(3.3);
    }
  });

  it('un viaje más lento cuesta menos Δv; uno más rápido, más', () => {
    const lento = planificarViajeALaLuna({ salidaMs: SALIDA, duracionMs: 4 * DIA });
    const rapido = planificarViajeALaLuna({ salidaMs: SALIDA, duracionMs: 2.5 * DIA });
    expect(lento.deltaVTliKmS).toBeLessThan(t.deltaVTliKmS);
    expect(rapido.deltaVTliKmS).toBeGreaterThan(t.deltaVTliKmS);
  });

  it('es reproducible y rechaza duraciones imposibles', () => {
    expect(planificarViajeALaLuna({ salidaMs: SALIDA })).toEqual(t);
    expect(() => planificarViajeALaLuna({ salidaMs: SALIDA, duracionMs: 1 * DIA })).toThrow(RangeError);
    expect(() => planificarViajeALaLuna({ salidaMs: SALIDA, duracionMs: 9 * DIA })).toThrow(RangeError);
    expect(() => planificarViajeALaLuna({ salidaMs: Number.NaN })).toThrow(RangeError);
  });
});

describe('viaje Luna–Tierra (vuelta)', () => {
  const v = planificarViajeALaTierra({ salidaMs: SALIDA });

  it('dura 3 días y está marcado como vuelta', () => {
    expect(v.salidaMs).toBe(SALIDA);
    expect(v.llegadaMs - v.salidaMs).toBe(3 * DIA);
    expect(v.inversa).toBe(true);
  });

  it('sale del centro de la Luna donde está al salir (dentro de 1 km)', () => {
    expect(dist(posicionEnTrayectoria(v, SALIDA), posicionCuerpoKm('luna', SALIDA))).toBeLessThan(1);
  });

  it('llega a la órbita baja de la Tierra (6.678 km del centro)', () => {
    expect(norma(posicionEnTrayectoria(v, v.llegadaMs))).toBeCloseTo(6678.137, 3);
  });

  it('es la ida recorrida al revés: a mitad de camino pasa por el mismo punto', () => {
    const ida = planificarViajeALaLuna({ salidaMs: SALIDA - 3 * DIA });
    expect(dist(posicionEnTrayectoria(v, SALIDA + 1.5 * DIA), posicionEnTrayectoria(ida, SALIDA - 1.5 * DIA))).toBeLessThan(1e-6);
  });

  it('los puntos para dibujar van de la salida a la llegada, en orden', () => {
    expect(v.puntos[0]!.tMs).toBe(SALIDA);
    expect(v.puntos[v.puntos.length - 1]!.tMs).toBe(v.llegadaMs);
    expect(dist(v.puntos[0]!.posicionKm, posicionEnTrayectoria(v, SALIDA))).toBeLessThan(1e-6);
    expect(dist(v.puntos[30]!.posicionKm, posicionEnTrayectoria(v, v.puntos[30]!.tMs))).toBeLessThan(1e-6);
  });
});
