/**
 * El motor tal como lo ven los tests y las pruebas de prompts de `functions` (el alias `@light-delay/motor` apunta acá en `vitest*.config.ts`):
 * todo igual, salvo que una partida nueva trae además el equipo escrito a mano de `equipoDePrueba.ts`, porque muchos tests parten de una empresa con
 * piloto y gerente. En el producto no pasa: ahí la empresa empieza solo con su ayudante. Una prueba puede pedir otra cosa pasando `equipoInicial`. También trae la nave alquilada de siempre (en el producto la empresa nace sin nave).
 */
import { GERENTE_DE_PRUEBA, CLIENTES_DE_PRUEBA, EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';
import { crearPartida as crearPartidaDelProducto, type ParametrosPartida } from './partida.js';

export * from './index.js';

export const crearPartida = (p: ParametrosPartida) => crearPartidaDelProducto({ equipoInicial: p.induccion ? [GERENTE_DE_PRUEBA] : EQUIPO_DE_PRUEBA, clientes: CLIENTES_DE_PRUEBA, ...p, sinNave: false });
