/**
 * Por qué no se pudo usar la IA del jugador. `sin-clave` e `invalida` pausan a sus miembros (nadie gasta tokens ajenos);
 * `sin-credito` y `otro` se cuentan pero no pausan.
 */
export type CodigoDeErrorIA = 'sin-clave' | 'invalida' | 'sin-credito' | 'otro';

export class ErrorDeIA extends Error {
  constructor(readonly codigo: CodigoDeErrorIA, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeIA';
  }
}

/** Del estado HTTP de la API del proveedor al motivo. */
export const codigoDeEstadoHttp = (estado: number): CodigoDeErrorIA => (estado === 401 || estado === 403 ? 'invalida' : estado === 402 || estado === 429 ? 'sin-credito' : 'otro');
