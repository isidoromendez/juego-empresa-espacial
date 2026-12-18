import { describe, expect, it } from 'vitest';
import { CLAVE_DE_TEMA, TEMAS, TEMA_INICIAL, aplicarTema, esTema, guardarTema, leerTema } from './temas.js';

const fakeAlmacen = (inicial: Record<string, string> = {}) => {
  const datos = { ...inicial };
  return { datos, getItem: (k: string) => datos[k] ?? null, setItem: (k: string, v: string) => void (datos[k] = v) };
};

describe('temas de la consola', () => {
  it('son seis: tres oscuros y tres claros, con ids únicos', () => {
    expect(TEMAS).toHaveLength(6);
    expect(TEMAS.filter((t) => t.modo === 'oscuro')).toHaveLength(3);
    expect(TEMAS.filter((t) => t.modo === 'claro')).toHaveLength(3);
    expect(new Set(TEMAS.map((t) => t.id)).size).toBe(6);
  });

  it('el inicial es el de siempre, Consola', () => {
    expect(TEMA_INICIAL).toBe('consola');
    expect(esTema(TEMA_INICIAL)).toBe(true);
  });

  it('esTema rechaza lo que no es un tema', () => {
    expect(esTema('papel')).toBe(true);
    expect(esTema('rosa')).toBe(false);
    expect(esTema(null)).toBe(false);
  });
});

describe('leerTema / guardarTema', () => {
  it('devuelve el guardado y, si falta o es inválido, el inicial', () => {
    expect(leerTema(fakeAlmacen({ [CLAVE_DE_TEMA]: 'nieve' }))).toBe('nieve');
    expect(leerTema(fakeAlmacen({ [CLAVE_DE_TEMA]: 'rosa' }))).toBe(TEMA_INICIAL);
    expect(leerTema(fakeAlmacen())).toBe(TEMA_INICIAL);
    expect(leerTema(undefined)).toBe(TEMA_INICIAL);
  });

  it('si el almacenamiento falla, no rompe', () => {
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
    expect(leerTema(roto)).toBe(TEMA_INICIAL);
    expect(() => guardarTema(roto, 'papel')).not.toThrow();
  });

  it('lo que se guarda se lee', () => {
    const a = fakeAlmacen();
    guardarTema(a, 'medianoche');
    expect(leerTema(a)).toBe('medianoche');
  });
});

describe('aplicarTema', () => {
  it('pone el tema en la raíz y tiñe la barra con el fondo del tema', () => {
    const puestos: Record<string, string> = {};
    const barra: Record<string, string> = {};
    aplicarTema('papel', { setAttribute: (n, v) => void (puestos[n] = v) }, { setAttribute: (n, v) => void (barra[n] = v) });
    expect(puestos['data-tema']).toBe('papel');
    expect(barra['content']).toBe('#f6f4ee');
  });

  it('funciona sin la barra del navegador', () => {
    const puestos: Record<string, string> = {};
    expect(() => aplicarTema('blanco', { setAttribute: (n, v) => void (puestos[n] = v) }, null)).not.toThrow();
    expect(puestos['data-tema']).toBe('blanco');
  });
});
