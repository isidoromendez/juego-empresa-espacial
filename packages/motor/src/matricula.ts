/** Matrículas de las naves (no son de las personas: viven en el motor). */
export interface Matricula {
  readonly matricula: string;
  /** Contador del mundo ya avanzado: guardarlo. */
  readonly contador: number;
}

/**
 * Matrícula con formato registro–tipo–número (por ejemplo LN-CG-0204). El
 * número viene de un contador único por mundo, así nunca se repite ni la
 * inventa la IA. Registro y tipo son dos letras mayúsculas.
 */
export function siguienteMatricula(contador: number, registro: string, tipo: string): Matricula {
  if (!/^[A-Z]{2}$/.test(registro) || !/^[A-Z]{2}$/.test(tipo)) {
    throw new RangeError('El registro y el tipo son dos letras mayúsculas');
  }
  if (!Number.isInteger(contador) || contador < 0) throw new RangeError('El contador debe ser un entero de 0 o más');
  const numero = contador + 1;
  if (numero > 9999) throw new RangeError('Se agotaron los números de matrícula del mundo (máximo 9999)');
  return { matricula: `${registro}-${tipo}-${String(numero).padStart(4, '0')}`, contador: numero };
}
