import { MAX_CASOS_EN_BANDEJA } from '@light-delay/contrato';
export { MAX_CASOS_EN_BANDEJA };
import type { CasoNoCubierto } from '@light-delay/personas';

/**
 * Bandeja global de casos no cubiertos (propuesta): abstracta y anónima. Guarda solo el caso (tres piezas de un
 * catálogo cerrado) y cuántos mundos distintos lo pidieron. Nunca guarda quién, ni qué mundo, ni texto, ni montos.
 */
export interface BandejaDeCasos {
  /**
   * Anota que este mundo encontró este caso. Un mismo mundo cuenta una sola vez por caso. Devuelve `true` si sumó un
   * mundo, `false` si ya estaba contado, o si la bandeja está llena y el caso es nuevo.
   */
  registrar(caso: CasoNoCubierto, mundoId: string, ahoraMs: number): Promise<boolean>;
}

