import { describe, expect, it } from 'vitest';
import { AVISO_DE_DEMORA_MS, CADA_LINEA_MS, LINEAS_DE_CARGA, RETARDO_INICIAL_MS, TOTAL_DE_LINEAS_MS, vistaDeCarga } from './carga.js';
import { conUnReintento } from './reintento.js';

describe('pantalla de carga', () => {
  it('al principio no muestra nada, para que una carga rápida no destelle', () => {
    expect(vistaDeCarga(0)).toEqual({ lineas: 0, esperando: false, tarda: false });
    expect(vistaDeCarga(RETARDO_INICIAL_MS - 1).lineas).toBe(0);
  });

  it('suelta una línea nueva cada tanto, de a una', () => {
    expect(vistaDeCarga(RETARDO_INICIAL_MS).lineas).toBe(1);
    expect(vistaDeCarga(RETARDO_INICIAL_MS + CADA_LINEA_MS).lineas).toBe(2);
    expect(vistaDeCarga(RETARDO_INICIAL_MS + 3 * CADA_LINEA_MS).lineas).toBe(4);
  });

  it('reparte todas las líneas en 8 segundos, después queda esperando y por último avisa que tarda', () => {
    const todas = vistaDeCarga(RETARDO_INICIAL_MS + (LINEAS_DE_CARGA.length - 1) * CADA_LINEA_MS);
    expect(todas.lineas).toBe(LINEAS_DE_CARGA.length);
    expect(todas.esperando).toBe(false);
    expect(CADA_LINEA_MS * LINEAS_DE_CARGA.length).toBe(TOTAL_DE_LINEAS_MS);
    expect(RETARDO_INICIAL_MS + TOTAL_DE_LINEAS_MS).toBeLessThan(AVISO_DE_DEMORA_MS);
    expect(vistaDeCarga(RETARDO_INICIAL_MS + LINEAS_DE_CARGA.length * CADA_LINEA_MS).esperando).toBe(true);
    expect(vistaDeCarga(AVISO_DE_DEMORA_MS - 1).tarda).toBe(false);
    expect(vistaDeCarga(AVISO_DE_DEMORA_MS).tarda).toBe(true);
  });

  it('los textos son genéricos: sirven para cualquier rubro', () => {
    const texto = LINEAS_DE_CARGA.join(' ').toLowerCase();
    for (const prohibida of ['flota', 'nave', 'carga', 'despert', 'firebase', 'servidor', 'base de datos']) expect(texto).not.toContain(prohibida);
  });
});

describe('conUnReintento', () => {
  it('si la primera sale bien, no reintenta', async () => {
    let n = 0;
    expect(await conUnReintento(async () => ++n, 1, async () => undefined)).toBe(1);
  });

  it('si la primera falla, espera y reintenta una vez', async () => {
    let n = 0;
    const esperas: number[] = [];
    const r = await conUnReintento(async () => (++n === 1 ? Promise.reject(new Error('x')) : 'ok'), 1500, async (ms) => void esperas.push(ms));
    expect(r).toBe('ok');
    expect(esperas).toEqual([1500]);
  });

  it('si falla las dos veces, tira el error', async () => {
    await expect(conUnReintento(async () => Promise.reject(new Error('dos')), 1, async () => undefined)).rejects.toThrow('dos');
  });
});
