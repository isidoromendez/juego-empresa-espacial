import { describe, expect, it } from 'vitest';
import { telemetriaDe } from './telemetria.js';

const tray = {
  salidaMs: 0,
  llegadaMs: 3_600_000,
  puntos: [
    { tMs: 0, posicionKm: [6671, 0, 0] as const },
    { tMs: 1_800_000, posicionKm: [100_000, 0, 0] as const },
    { tMs: 3_600_000, posicionKm: [384_000, 0, 0] as const },
  ],
};

describe('telemetría sintética', () => {
  it('es determinística: mismos datos, mismos valores', () => {
    expect(telemetriaDe('LN-CG-0001', 'transito', tray, 900_000)).toEqual(telemetriaDe('LN-CG-0001', 'transito', tray, 900_000));
  });

  it('en tránsito se aleja: más distancia, más demora y menos combustible', () => {
    const a = telemetriaDe('LN-CG-0001', 'transito', tray, 600_000);
    const b = telemetriaDe('LN-CG-0001', 'transito', tray, 3_000_000);
    expect(b.distanciaTierraKm).toBeGreaterThan(a.distanciaTierraKm);
    expect(b.demoraMs).toBeGreaterThan(a.demoraMs);
    expect(b.combustiblePct).toBeLessThan(a.combustiblePct);
    expect(a.velocidadKmS).toBeGreaterThan(0);
  });

  it('en la Luna, la demora es de ~1,3 s; en la Tierra, casi nada', () => {
    expect(telemetriaDe('X', 'luna', null, 0).demoraMs).toBeGreaterThan(1200);
    expect(telemetriaDe('X', 'luna', null, 0).demoraMs).toBeLessThan(1400);
    expect(telemetriaDe('X', 'tierra', null, 0).demoraMs).toBeLessThan(50);
  });

  it('cambia con el minuto (el ruido de los sensores) pero poco', () => {
    const t0 = telemetriaDe('LN-CG-0001', 'orbita-lunar', null, 0);
    const t1 = telemetriaDe('LN-CG-0001', 'orbita-lunar', null, 120_000);
    expect(Math.abs(t0.temperaturaCasco - t1.temperaturaCasco)).toBeLessThanOrEqual(6);
  });
});
