import { describe, expect, it } from 'vitest';
import { siguienteMatricula } from './matricula.js';

describe('matrículas', () => {
  it('formato registro–tipo–número con contador único por mundo', () => {
    expect(siguienteMatricula(203, 'LN', 'CG')).toEqual({ matricula: 'LN-CG-0204', contador: 204 });
    const a = siguienteMatricula(0, 'TR', 'CG');
    const b = siguienteMatricula(a.contador, 'LN', 'TX');
    expect([a.matricula, b.matricula]).toEqual(['TR-CG-0001', 'LN-TX-0002']);
  });

  it('valida el formato y el límite', () => {
    expect(() => siguienteMatricula(0, 'ln', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(0, 'LNA', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(-1, 'LN', 'CG')).toThrow(RangeError);
    expect(() => siguienteMatricula(9999, 'LN', 'CG')).toThrow(RangeError);
    expect(siguienteMatricula(9998, 'LN', 'CG').matricula).toBe('LN-CG-9999');
  });
});
