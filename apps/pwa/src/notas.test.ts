import { describe, expect, it } from 'vitest';
import { MAXIMO_DE_NOTA, textoDeNota } from './notas.js';

describe('notas del legajo', () => {
  it('recorta espacios y rechaza lo vacío', () => {
    expect(textoDeNota('  Llega tarde  ')).toBe('Llega tarde');
    expect(textoDeNota('   ')).toBeNull();
    expect(textoDeNota('')).toBeNull();
  });

  it('respeta el máximo de las reglas', () => {
    expect(textoDeNota('a'.repeat(MAXIMO_DE_NOTA))).not.toBeNull();
    expect(textoDeNota('a'.repeat(MAXIMO_DE_NOTA + 1))).toBeNull();
  });
});
