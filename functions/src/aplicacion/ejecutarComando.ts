import { PedidoComando, type RespuestaComando } from '@light-delay/modelo';
import type { Reloj } from '../puertos/reloj.js';

export type CodigoDeError = 'no-autenticado' | 'pedido-invalido';

/** Error de negocio; la capa de entrada lo traduce al error que ve la PWA. */
export class ErrorDeComando extends Error {
  constructor(
    readonly codigo: CodigoDeError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorDeComando';
  }
}

export interface Dependencias {
  reloj: Reloj;
}

/** Caso de uso: valida el pedido y ejecuta el comando. Hoy solo `ping`; el motor se suma en la etapa 1. */
export function ejecutarComando(uid: string | undefined, datos: unknown, deps: Dependencias): RespuestaComando {
  if (!uid) throw new ErrorDeComando('no-autenticado', 'Tenés que iniciar sesión.');

  const pedido = PedidoComando.safeParse(datos);
  if (!pedido.success) throw new ErrorDeComando('pedido-invalido', 'El pedido no es válido.');

  const { cmd } = pedido.data;
  switch (cmd.tipo) {
    case 'ping':
      return { tipo: 'pong', uid, ahora: deps.reloj.ahora().toISOString() };
    default: {
      const inalcanzable: never = cmd.tipo;
      throw new ErrorDeComando('pedido-invalido', `Comando desconocido: ${String(inalcanzable)}`);
    }
  }
}
