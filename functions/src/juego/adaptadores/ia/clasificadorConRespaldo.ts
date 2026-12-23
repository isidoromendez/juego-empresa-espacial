import type { EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';
import type { ClasificadorDeEventos } from '../../puertos/clasificadorDeEventos.js';

/** Prueba con el primer clasificador y, si falla, con el segundo. Si fallan los dos, se propaga la falla del primero. */
export class ClasificadorConRespaldo implements ClasificadorDeEventos {
  constructor(
    private readonly primero: ClasificadorDeEventos,
    private readonly respaldo: ClasificadorDeEventos,
  ) {}

  async clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar> {
    try {
      return await this.primero.clasificar(entrada);
    } catch (primera) {
      try {
        return await this.respaldo.clasificar(entrada);
      } catch {
        throw primera;
      }
    }
  }
}
