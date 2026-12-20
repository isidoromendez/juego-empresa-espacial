import { EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';
import type { ClasificadorDeEventos } from '../../puertos/clasificadorDeEventos.js';

/** Clasificador falso para pruebas y CI (sin red): puntúa con lo que indique `puntuar` y valida entrada y salida con el contrato. */
export class ClasificadorFalso implements ClasificadorDeEventos {
  readonly llamadas: EntradaDeClasificar[] = [];

  constructor(private readonly puntuar: (evento: EntradaDeClasificar['evento'], interes: EntradaDeClasificar['intereses'][number]) => number = () => 0) {}

  async clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar> {
    const valida = EntradaDeClasificar.parse(entrada);
    this.llamadas.push(valida);
    const puntajes = Object.fromEntries(valida.intereses.map((i) => [i.id, this.puntuar(valida.evento, i)]));
    return SalidaDeClasificar.parse({ puntajes });
  }
}
