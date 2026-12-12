import { describe, expect, it } from 'vitest';
import {
  VELOCIDAD_LUZ_KM_S,
  KM_POR_UA,
  demoraSenialSegundos,
  distanciaKm,
  periodoOrbitalSegundos,
  posicionCuerpoKm,
  type Ubicacion,
} from './espacio.js';
import { aInstanteReal } from './tiempo.js';

const DIA = 86_400_000;
const ms = (iso: string) => Date.parse(iso);
const norma = (v: readonly [number, number, number]) => Math.hypot(v[0], v[1], v[2]);

const buenosAires: Ubicacion = { tipo: 'tierra', latitudGrados: -34.6, longitudGrados: -58.4 };
const ecuador0: Ubicacion = { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 };
const ecuador180: Ubicacion = { tipo: 'tierra', latitudGrados: 0, longitudGrados: 180 };
const lunaCaraVisible: Ubicacion = { tipo: 'luna', latitudGrados: 0, longitudGrados: 0 };

/** Instante real cuya fecha del juego es la fecha dada (las efemérides usan la del juego). */
const realParaJuego = (isoJuego: string) => aInstanteReal(ms(isoJuego));

describe('efemérides', () => {
  it('el perigeo de la Luna del 5/11/2025 está a ~356.980 km (valor publicado)', () => {
    // El motor usa la fecha del juego: pedimos el instante real que cae en esa fecha del juego.
    const t = realParaJuego('2025-11-05T13:19:00.000Z');
    expect(Math.abs(norma(posicionCuerpoKm('luna', t)) - 356_980)).toBeLessThan(300);
  });

  it('la distancia Tierra–Luna queda siempre entre 356.000 y 407.000 km', () => {
    let min = Infinity;
    let max = 0;
    for (let d = 0; d < 400; d++) {
      const r = norma(posicionCuerpoKm('luna', ms('2026-12-12T00:00:00Z') + d * DIA));
      min = Math.min(min, r);
      max = Math.max(max, r);
    }
    expect(min).toBeGreaterThan(356_000);
    expect(max).toBeLessThan(407_000);
  });

  it('el Sol está a ~1 UA y Marte entre 0,37 y 2,7 UA', () => {
    const t = ms('2026-12-12T00:00:00Z');
    const sol = norma(posicionCuerpoKm('sol', t)) / KM_POR_UA;
    expect(sol).toBeGreaterThan(0.98);
    expect(sol).toBeLessThan(1.02);
    const marte = norma(posicionCuerpoKm('marte', t)) / KM_POR_UA;
    expect(marte).toBeGreaterThan(0.37);
    expect(marte).toBeLessThan(2.7);
  });
});

describe('demora de señal Δt', () => {
  it('es cero en el mismo lugar y simétrica', () => {
    const t = ms('2026-12-12T00:00:00Z');
    expect(demoraSenialSegundos(buenosAires, buenosAires, t)).toBeCloseTo(0, 9);
    expect(demoraSenialSegundos(buenosAires, lunaCaraVisible, t)).toBeCloseTo(
      demoraSenialSegundos(lunaCaraVisible, buenosAires, t),
      9,
    );
  });

  it('dos puntos opuestos del ecuador: un diámetro terrestre (12.756 km → ~42,55 ms)', () => {
    const t = ms('2026-12-12T00:00:00Z');
    expect(distanciaKm(ecuador0, ecuador180, t)).toBeCloseTo(2 * 6378.137, 0);
    expect(demoraSenialSegundos(ecuador0, ecuador180, t)).toBeCloseTo(12_756.274 / VELOCIDAD_LUZ_KM_S, 4);
  });

  it('Tierra–Luna (superficies, según dónde esté la Luna en el cielo) entre 1,1 y 1,39 s todo el año', () => {
    let min = Infinity;
    let max = 0;
    for (let d = 0; d < 366; d++) {
      const dt = demoraSenialSegundos(buenosAires, lunaCaraVisible, ms('2026-01-01T00:00:00Z') + d * DIA);
      min = Math.min(min, dt);
      max = Math.max(max, dt);
    }
    expect(min).toBeGreaterThan(1.1);
    expect(max).toBeLessThan(1.39);
  });

  it('centro de la Tierra al centro de la Luna: entre 1,18 y 1,36 s', () => {
    for (let d = 0; d < 400; d++) {
      const dt = norma(posicionCuerpoKm('luna', ms('2026-12-12T00:00:00Z') + d * DIA)) / VELOCIDAD_LUZ_KM_S;
      expect(dt).toBeGreaterThan(1.18);
      expect(dt).toBeLessThan(1.36);
    }
  });

  it('nave en órbita lunar a 100 km: Δt cercano al del centro de la Luna (±0,03 s)', () => {
    const t = ms('2026-12-12T00:00:00Z');
    const orbita: Ubicacion = {
      tipo: 'orbita-lunar',
      altitudKm: 100,
      inclinacionGrados: 90,
      nodoGrados: 0,
      faseGrados: 0,
      epocaMs: t,
    };
    const centro = norma(posicionCuerpoKm('luna', t)) / VELOCIDAD_LUZ_KM_S;
    expect(Math.abs(demoraSenialSegundos(ecuador0, orbita, t) - centro)).toBeLessThan(0.03);
    expect(distanciaKm(orbita, { tipo: 'transito', posicionKm: posicionCuerpoKm('luna', t) }, t)).toBeCloseTo(1837.4, 3);
  });

  it('la órbita baja da un período de ~92,6 min a 408 km y se repite al cumplirlo', () => {
    const periodo = periodoOrbitalSegundos('tierra', 408);
    expect(periodo / 60).toBeGreaterThan(92);
    expect(periodo / 60).toBeLessThan(93);
    const t = ms('2026-12-12T00:00:00Z');
    const leo: Ubicacion = { tipo: 'orbita-terrestre', altitudKm: 408, inclinacionGrados: 51.6, nodoGrados: 30, faseGrados: 10, epocaMs: t };
    expect(distanciaKm(leo, leo, t)).toBe(0);
    const despues: Ubicacion = { ...leo, epocaMs: t - periodo * 1000 };
    expect(distanciaKm(leo, despues, t)).toBeLessThan(1e-6 * 6786);
  });

  it('en tránsito usa la posición dada', () => {
    const t = ms('2026-12-12T00:00:00Z');
    const nave: Ubicacion = { tipo: 'transito', posicionKm: [299_792.458, 0, 0] };
    const origen: Ubicacion = { tipo: 'transito', posicionKm: [0, 0, 0] };
    expect(demoraSenialSegundos(origen, nave, t)).toBeCloseTo(1, 9);
  });
});
