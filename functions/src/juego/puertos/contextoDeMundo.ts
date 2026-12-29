import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * En qué mundo está trabajando la ejecución actual. Quien llama al modelo de IA no sabe de quién es el mundo
 * (el pedido solo trae sistema y usuario), pero la IA de cada jugador es la suya: el motor y los comandos
 * marcan el mundo una sola vez, en la puerta, y el modelo lo lee de acá.
 */
const almacen = new AsyncLocalStorage<{ readonly mundoId: string }>();

export const enMundo = <T>(mundoId: string, trabajo: () => Promise<T>): Promise<T> => almacen.run({ mundoId }, trabajo);

export const mundoActual = (): string | undefined => almacen.getStore()?.mundoId;
