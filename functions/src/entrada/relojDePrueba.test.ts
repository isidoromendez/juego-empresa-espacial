import { describe, expect, it } from 'vitest';
import { RelojConDesfase, UIDS_DE_PRUEBA, esCuentaDePrueba, leerDesfase, rutaDelDesfase } from './relojDePrueba.js';

describe('reloj de prueba', () => {
  it('suma el desfase a la hora real', () => {
    const r = new RelojConDesfase(0);
    r.sumar(3_600_000);
    r.sumar(60_000);
    expect(r.desfase).toBe(3_660_000);
    expect(r.ahora().getTime() - Date.now()).toBeGreaterThanOrEqual(3_659_900);
  });

  it('solo las cuentas de la lista son de prueba, y las demás nunca tienen desfase aunque exista el documento', async () => {
    expect(esCuentaDePrueba(UIDS_DE_PRUEBA[0]!)).toBe(true);
    expect(esCuentaDePrueba('cualquiera')).toBe(false);
    const db = { doc: () => ({ get: async () => ({ get: () => 5_000_000 }) }) };
    expect(await leerDesfase(db as never, 'cualquiera')).toBe(0);
    expect(await leerDesfase(db as never, UIDS_DE_PRUEBA[0]!)).toBe(5_000_000);
  });

  it('ignora valores raros guardados', async () => {
    for (const v of [undefined, -1, 1.5, 'x', Number.NaN]) {
      const db = { doc: () => ({ get: async () => ({ get: () => v }) }) };
      expect(await leerDesfase(db as never, UIDS_DE_PRUEBA[0]!)).toBe(0);
    }
  });

  it('el documento vive bajo la cuenta', () => {
    expect(rutaDelDesfase('u1')).toBe('usuarios/u1/prueba/reloj');
  });
});
