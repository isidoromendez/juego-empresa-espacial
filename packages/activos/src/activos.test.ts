import { describe, expect, it } from 'vitest';
import { nuevoAzar } from '@light-delay/comun';
import { cargaMaximaParaDeltaV, deltaVDisponible, propelenteParaDeltaV } from './fisica.js';
import { generarActivosDelMundo, valorDeUnidad, type OrganizacionParaActivos } from './mundoDeActivos.js';

const ORGS: readonly OrganizacionParaActivos[] = [
  { id: 'o-astillero-a', funcion: 'astillero' },
  { id: 'o-astillero-b', funcion: 'astillero' },
  { id: 'o-arrendador', funcion: 'arrendador' },
  { id: 'o-lanzadora-t', funcion: 'lanzadora', cuerpo: 'tierra' },
  { id: 'o-lanzadora-l', funcion: 'lanzadora', cuerpo: 'luna' },
  { id: 'o-estacion-1', funcion: 'estacion-de-carga', cuerpo: 'tierra' },
  { id: 'o-estacion-2', funcion: 'estacion-de-carga', cuerpo: 'luna' },
  { id: 'o-taller', funcion: 'taller' },
];

describe('física del cohete', () => {
  it('el propelente para un delta V y el delta V de ese propelente son inversos', () => {
    const prop = propelenteParaDeltaV({ ispS: 380, masaSecaYCargaKg: 12_000, deltaVMs: 4_000 });
    expect(deltaVDisponible({ ispS: 380, masaSecaYCargaKg: 12_000, propelenteKg: prop })).toBeCloseTo(4_000, 6);
  });
  it('sin delta V no hay propelente, y sin propelente no hay delta V', () => {
    expect(propelenteParaDeltaV({ ispS: 380, masaSecaYCargaKg: 12_000, deltaVMs: 0 })).toBe(0);
    expect(deltaVDisponible({ ispS: 380, masaSecaYCargaKg: 12_000, propelenteKg: 0 })).toBe(0);
  });
  it('más carga, menos delta V con el mismo tanque', () => {
    const a = deltaVDisponible({ ispS: 380, masaSecaYCargaKg: 10_000, propelenteKg: 20_000 });
    const b = deltaVDisponible({ ispS: 380, masaSecaYCargaKg: 14_000, propelenteKg: 20_000 });
    expect(b).toBeLessThan(a);
  });
  it('la carga máxima es la que deja justo el delta V pedido, sin pasarse de la bodega', () => {
    const arg = { ispS: 380, masaSecaKg: 9_000, propelenteKg: 25_000, bodegaKg: 5_000, deltaVMs: 3_500 };
    const c = cargaMaximaParaDeltaV(arg);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThanOrEqual(5_000);
    if (c < 5_000) expect(deltaVDisponible({ ispS: 380, masaSecaYCargaKg: 9_000 + c, propelenteKg: 25_000 })).toBeCloseTo(3_500, 3);
    expect(cargaMaximaParaDeltaV({ ...arg, deltaVMs: 20_000 })).toBe(0);
  });
});

describe('activos del mundo', () => {
  const m = generarActivosDelMundo({ organizaciones: ORGS, azar: nuevoAzar(42), enMs: 0 });
  it('cada astillero tiene dos series y las de distintos astilleros difieren en rendimiento', () => {
    const a = m.series.filter((s) => s.astilleroId === 'o-astillero-a');
    const b = m.series.filter((s) => s.astilleroId === 'o-astillero-b');
    expect(a).toHaveLength(2);
    expect(b).toHaveLength(2);
    expect(Math.max(...a.map((s) => s.ispS))).toBeLessThan(Math.min(...b.map((s) => s.ispS)) + 1);
    expect(a.every((s) => s.ispS >= 330 && s.ispS <= 360)).toBe(true);
  });
  it('el tanque de cada nave alcanza para el delta V con el que se diseñó', () => {
    for (const s of m.series.filter((x) => x.capacidades.includes('propulsion'))) {
      const dv = deltaVDisponible({ ispS: s.ispS, masaSecaYCargaKg: s.masaSecaKg + s.bodegaKg / 2, propelenteKg: s.tanqueKg });
      expect(Math.abs(dv - s.deltaVDeDisenoMs) / s.deltaVDeDisenoMs).toBeLessThan(0.02);
    }
  });
  it('las naves orbitales no aterrizan y las lanzadoras sí', () => {
    const orbitales = m.series.filter((s) => s.astilleroId.startsWith('o-astillero'));
    expect(orbitales.every((s) => !s.capacidades.includes('aterrizar'))).toBe(true);
    const lanz = m.series.filter((s) => s.astilleroId.startsWith('o-lanzadora'));
    expect(lanz).toHaveLength(2);
    expect(lanz.every((s) => s.capacidades.includes('aterrizar'))).toBe(true);
    expect(lanz.find((s) => s.astilleroId === 'o-lanzadora-t')!.deltaVDeDisenoMs).toBeGreaterThan(9_000);
    expect(lanz.find((s) => s.astilleroId === 'o-lanzadora-l')!.deltaVDeDisenoMs).toBeLessThan(2_500);
  });
  it('las unidades de una serie nacen iguales de especificación y distintas de condición si son usadas', () => {
    const usadas = m.unidades.filter((u) => u.duenoId === 'o-arrendador');
    expect(usadas).toHaveLength(4);
    expect(new Set(usadas.map((u) => u.serieId)).size).toBe(1);
    expect(usadas.every((u) => u.condicion < 0.9)).toBe(true);
    expect(m.unidades.filter((u) => u.duenoId === 'o-astillero-a').every((u) => u.condicion === 1)).toBe(true);
  });
  it('una nave usada barata cuesta del orden de lo que decidió Isidoro (unos 500.000)', () => {
    const u = m.unidades.find((x) => x.duenoId === 'o-arrendador')!;
    const v = valorDeUnidad(m.series.find((s) => s.id === u.serieId)!, u);
    expect(v).toBeGreaterThan(250_000);
    expect(v).toBeLessThan(700_000);
  });
  it('hay una estación por cuerpo con tanque y un taller', () => {
    expect(m.series.filter((s) => s.capacidades.includes('surtidor'))).toHaveLength(2);
    expect(m.series.filter((s) => s.capacidades.includes('taller'))).toHaveLength(1);
  });
  it('es determinístico por semilla y los ids son únicos', () => {
    expect(generarActivosDelMundo({ organizaciones: ORGS, azar: nuevoAzar(42), enMs: 0 })).toEqual(m);
    expect(new Set(m.unidades.map((u) => u.id)).size).toBe(m.unidades.length);
    expect(new Set(m.series.map((s) => s.id)).size).toBe(m.series.length);
  });
});

import { HERRAMIENTAS_BASICAS_DE_LOGISTICA, calculadoraDeCarga, herramientasDe } from './herramientas.js';

describe('herramientas', () => {
  const nave = { masaSecaKg: 9_000, ispS: 380, tanqueKg: 25_000, bodegaKg: 5_000, combustibleKg: 10_000 };
  it('las básicas de logística son cuatro y toda empresa las ofrece', () => {
    expect(HERRAMIENTAS_BASICAS_DE_LOGISTICA.map((h) => h.id)).toEqual(['calculadora-de-salidas', 'calculadora-de-carga', 'consulta-de-combustible', 'libro-de-cuentas']);
    expect(herramientasDe('e-1', 'logística')).toHaveLength(4);
  });
  it('la calculadora de carga da la carga máxima y el combustible para una carga pedida', () => {
    const r = calculadoraDeCarga(nave, { deltaVMs: 3_500, cargaKg: 2_000 });
    expect(r.cargaMaximaKg).toBeGreaterThan(r.cargaMaximaConElCombustibleDeHoyKg);
    expect(r.combustibleNecesarioKg).toBe(Math.ceil(propelenteParaDeltaV({ ispS: 380, masaSecaYCargaKg: 11_000, deltaVMs: 3_500 })));
    expect(r.entraEnElTanque).toBe(true);
  });
  it('pedir más carga que la bodega, o más combustible que el tanque, no entra', () => {
    expect(calculadoraDeCarga(nave, { deltaVMs: 3_500, cargaKg: 9_000 }).entraEnElTanque).toBe(false);
    expect(calculadoraDeCarga(nave, { deltaVMs: 9_000, cargaKg: 1_000 }).entraEnElTanque).toBe(false);
  });
  it('sin carga pedida no calcula combustible', () => {
    const r = calculadoraDeCarga(nave, { deltaVMs: 3_500 });
    expect(r.combustibleNecesarioKg).toBeNull();
    expect(r.entraEnElTanque).toBeNull();
  });
});

import { cotizarCarga, precioPorKg, producido, ritmoConEscasez, generarActivosDelMundo as generarMundo } from './index.js';

describe('combustible puro', () => {
  it('el precio es el base con el tanque lleno y crece al vaciarse', () => {
    expect(precioPorKg({ stockKg: 100, capacidadKg: 100, precioBase: 2 })).toBe(2);
    expect(precioPorKg({ stockKg: 0, capacidadKg: 100, precioBase: 2 })).toBe(8);
    expect(precioPorKg({ stockKg: 50, capacidadKg: 100, precioBase: 2 })).toBeGreaterThan(2);
  });
  it('cotizar dice si alcanza el stock', () => {
    expect(cotizarCarga({ stockKg: 10, capacidadKg: 100, precioBase: 2, kg: 50 }).alcanza).toBe(false);
  });
  it('la producción respeta ritmo, reserva y tanque', () => {
    const w = generarMundo({ organizaciones: [{ id: 'p', funcion: 'productor-de-combustible', cuerpo: 'luna' }], azar: nuevoAzar(5), enMs: 0 });
    const serie = w.series[0]!;
    const u = { ...w.unidades[0]!, combustibleKg: 0, reservaKg: 10_000, produccionAlMs: 0 };
    expect(producido({ serie, unidad: u, ahoraMs: 86_400_000 })).toBe(10_000); // la reserva manda
    expect(producido({ serie, unidad: { ...u, reservaKg: 1e9 }, ahoraMs: 86_400_000 })).toBe(serie.ritmoDeProduccionKgPorDia);
  });
  it('la escasez baja el ritmo sin pasarse', () => {
    expect(ritmoConEscasez(1000, 0.4)).toBe(600);
    expect(ritmoConEscasez(1000, 2)).toBe(0);
  });
});
