import { describe, expect, it } from 'vitest';
import { costoEstimado, resumir, textoDeCosto, usoDeDocumento } from './costoIA.js';

describe('costo de IA', () => {
  it('lee un documento incompleto o raro sin romperse', () => {
    expect(usoDeDocumento('2026-12-13', undefined)).toEqual({ dia: '2026-12-13', llamadas: 0, tokensEntrada: 0, tokensSalida: 0, ms: 0 });
    expect(usoDeDocumento('d', { llamadas: 'x', tokensEntrada: -5, tokensSalida: 10 })).toMatchObject({ llamadas: 0, tokensEntrada: 0, tokensSalida: 10 });
  });
  it('suma los días y calcula el costo estimado y la espera media', () => {
    const r = resumir([
      { dia: 'a', llamadas: 2, tokensEntrada: 1_000_000, tokensSalida: 0, ms: 3000 },
      { dia: 'b', llamadas: 2, tokensEntrada: 0, tokensSalida: 1_000_000, ms: 1000 },
    ]);
    expect(r).toMatchObject({ llamadas: 4, tokens: 2_000_000, msPorLlamada: 1000 });
    expect(r.costo).toBeCloseTo(0.5);
    expect(resumir([])).toMatchObject({ llamadas: 0, msPorLlamada: 0 });
  });
  it('escribe el costo en castellano', () => {
    expect(textoDeCosto(0.004)).toBe('menos de US$ 0,01');
    expect(textoDeCosto(1.5)).toBe('US$ 1,50');
    expect(costoEstimado({ tokensEntrada: 0, tokensSalida: 0 })).toBe(0);
  });
});
