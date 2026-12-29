import { PedidoIA, RespuestaIA } from '@light-delay/modelo';
import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase.js';

const llamar = httpsCallable<unknown, unknown>(functions, 'ia');

/** Cliente de la función `ia`: carga, borra o consulta la IA del jugador. La key viaja solo en este pedido y no se guarda en la PWA. */
export async function pedirIA(pedido: PedidoIA): Promise<RespuestaIA> {
  const r = await llamar(PedidoIA.parse(pedido));
  return RespuestaIA.parse(r.data);
}
