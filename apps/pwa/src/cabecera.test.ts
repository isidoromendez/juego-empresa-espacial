import { describe, expect, it } from 'vitest';
import { NOMBRE_DEL_JUEGO, textoDeCabecera } from './cabecera.js';

describe('textoDeCabecera', () => {
  it('con empresa: su nombre arriba y Light Delay debajo', () => {
    expect(textoDeCabecera('Transportes Selene')).toEqual({ titulo: 'Transportes Selene', marca: NOMBRE_DEL_JUEGO });
  });

  it('recorta los espacios del nombre', () => {
    expect(textoDeCabecera('  Astillero Sur ').titulo).toBe('Astillero Sur');
  });

  it('sin empresa todavía (o con un dato inválido): la marca del juego como título y nada debajo', () => {
    for (const v of [undefined, null, '', '   ', 42]) {
      expect(textoDeCabecera(v)).toEqual({ titulo: NOMBRE_DEL_JUEGO, marca: null });
    }
  });
});
