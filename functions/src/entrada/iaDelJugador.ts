import { z } from 'zod';
import type { PedidoIA as PedidoDeIA, RespuestaIA } from '@light-delay/modelo';
import { ModeloHttp, type Fetch } from '../juego/adaptadores/ia/modeloHttp.js';
import { ModeloGemini } from '../juego/adaptadores/genkit/modeloGemini.js';
import { type Resolver, urlBaseSegura } from '../juego/adaptadores/ia/urlSegura.js';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import type { RepositorioDeIA } from '../juego/puertos/repositorioDeIA.js';

export interface DepsDeIADelJugador {
  readonly repo: RepositorioDeIA;
  readonly ahora: () => number;
  readonly resolver: Resolver;
  /** Para probar sin red: fabrica el modelo con el que se prueba la key. */
  readonly modeloDePrueba?: (p: Extract<PedidoDeIA, { tipo: 'guardar' }>, baseUrl: string | undefined) => ModeloIA;
  readonly http?: Fetch;
}

/** La llamada mínima con la que se prueba una key antes de guardarla: poco gasto, y comprueba clave, modelo y dirección a la vez. */
const PRUEBA = { tarea: 'responder', sistema: 'Es una prueba de conexión.', usuario: 'Contestá con {"ok": true}.', esquema: z.unknown(), limiteTokensSalida: 200, formatoJson: 'Contestá SOLO con {"ok": true}.' } as const;

/** Guarda (después de probarla) o borra la IA del jugador. Si la prueba falla no se guarda nada y el motivo vuelve para que lo vea. */
export async function guardarIADelJugador(d: DepsDeIADelJugador, uid: string, pedido: PedidoDeIA): Promise<RespuestaIA> {
  if (pedido.tipo === 'estado') throw new Error('El estado lo contesta la entrada.');
  if (pedido.tipo === 'borrar') {
    await d.repo.borrar(uid);
    return { tipo: 'borrada' };
  }
  const baseUrl = pedido.proveedor === 'compatible' ? await urlBaseSegura(pedido.baseUrl ?? '', d.resolver) : undefined;
  const modelo: ModeloIA = d.modeloDePrueba
    ? d.modeloDePrueba(pedido, baseUrl)
    : pedido.proveedor === 'google'
      ? new ModeloGemini(() => pedido.clave, pedido.modelo)
      : new ModeloHttp(pedido.proveedor, pedido.clave, pedido.modelo, baseUrl, d.http);
  try {
    await modelo.generar(PRUEBA);
  } catch (e) {
    throw new Error(`No se pudo probar esa key con ${pedido.modelo}: ${(e as Error).message.split(pedido.clave).join('***').slice(0, 300)}`);
  }
  await d.repo.guardar(uid, { proveedor: pedido.proveedor, modelo: pedido.modelo, ...(baseUrl ? { baseUrl } : {}), clave: pedido.clave }, d.ahora());
  return { tipo: 'guardada', ultimos4: pedido.clave.slice(-4) };
}
