import { PedidoComando, RespuestaComando, VERSION_API, nuevaIdempotencia, type Comando } from '@light-delay/modelo';
import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase.js';

const llamar = httpsCallable<unknown, unknown>(functions, 'comando');

/** Cliente tipado de la función `comando`: valida el pedido antes de mandarlo y la respuesta al recibirla. */
export async function ejecutar(cmd: Comando): Promise<RespuestaComando> {
  const pedido = PedidoComando.parse({
    idempotencia: nuevaIdempotencia(Date.now(), crypto.getRandomValues(new Uint8Array(10))),
    versionApi: VERSION_API,
    cmd,
  });
  const resultado = await llamar(pedido);
  return RespuestaComando.parse(resultado.data);
}
