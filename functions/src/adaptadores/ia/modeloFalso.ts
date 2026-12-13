import type { ModeloIA, PedidoIA, UsoIA } from '../../puertos/modeloIA.js';

/** Modelo falso para pruebas y CI (sin red): devuelve lo que le indique `responder`, validado con el esquema. */
export class ModeloFalso implements ModeloIA {
  readonly pedidos: PedidoIA<unknown>[] = [];

  constructor(private readonly responder: (pedido: PedidoIA<unknown>) => unknown | Promise<unknown>) {}

  async generar<T>(pedido: PedidoIA<T>): Promise<{ salida: T; uso: UsoIA }> {
    this.pedidos.push(pedido);
    const cruda = await this.responder(pedido);
    const salida = pedido.esquema.parse(cruda); // la salida del modelo siempre se valida
    return { salida, uso: { modelo: 'falso', tokensEntrada: Math.ceil((pedido.sistema.length + pedido.usuario.length) / 4), tokensSalida: 20, ms: 1 } };
  }
}
