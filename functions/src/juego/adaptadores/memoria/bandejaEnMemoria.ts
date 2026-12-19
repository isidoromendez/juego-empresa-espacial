import { type CasoNoCubierto, claveDeCaso } from '@light-delay/personas';
import { type BandejaDeCasos, MAX_CASOS_EN_BANDEJA } from '../../puertos/bandejaDeCasos.js';
import type { Huella } from '../../puertos/huella.js';

export class BandejaDeCasosEnMemoria implements BandejaDeCasos {
  readonly casos = new Map<string, { caso: CasoNoCubierto; mundos: number; actualizadoMs: number }>();
  private readonly contados = new Set<string>();
  constructor(private readonly huella: Huella) {}
  async registrar(caso: CasoNoCubierto, mundoId: string, ahoraMs: number): Promise<boolean> {
    const clave = claveDeCaso(caso);
    const marca = this.huella(`${mundoId}|${clave}`);
    if (this.contados.has(marca)) return false;
    const actual = this.casos.get(clave);
    if (!actual && this.casos.size >= MAX_CASOS_EN_BANDEJA) return false;
    this.contados.add(marca);
    this.casos.set(clave, { caso, mundos: (actual?.mundos ?? 0) + 1, actualizadoMs: ahoraMs });
    return true;
  }
}
