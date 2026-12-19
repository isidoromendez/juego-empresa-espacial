/**
 * Conecta el puerto `Despertador` del juego con el proveedor de personas real y le da su modelo de lenguaje (Gemini).
 * Es parte de `entrada`: la única pieza que conoce a los dos módulos.
 */
import { z } from 'zod';
import type { EntradaDeDespertar } from '@light-delay/contrato';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import type { Despertador } from '../juego/puertos/despertador.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import type { ModeloDeLenguaje } from '../personas/puertos/modeloDeLenguaje.js';
import type { RepositorioDePersonas } from '../personas/puertos/repositorioDePersonas.js';

const FORMATO_DE_DESPERTAR =
  'Contestá SOLO con un objeto JSON válido, sin texto alrededor. Todos los campos son opcionales: ' +
  '{"mensaje":{"para":string,"texto":string},"accion":{"funcion":string,"argumentos":{...}},"preguntaAlDueno":{"pregunta":string},"pideDespertarEnMs":number,"guardarRecuerdo":{"texto":string},"guardarCriterio":{"texto":string,"estructura":{...}},"guardarCostumbre":{"texto":string,"estructura":{...}},"ajustarRelacion":{"confianza":number,"lealtad":number,"roces":number}}. ' +
  'Una acción o una pregunta, no las dos.';

export const modeloDeLenguajeSobre = (modelo: ModeloIA): ModeloDeLenguaje => ({
  generar: async (p) => (await modelo.generar({ tarea: 'responder', sistema: p.sistema, usuario: p.usuario, esquema: z.unknown(), limiteTokensSalida: p.limiteTokensSalida, formatoJson: FORMATO_DE_DESPERTAR })).salida,
});

export function despertadorDelProveedor(repo: RepositorioDePersonas, modelo: ModeloIA, ahora: () => number): Despertador {
  let n = 0;
  const proveedor = new ProveedorDePersonas({ repo, modelo: modeloDeLenguajeSobre(modelo), nuevoId: () => `p-${ahora().toString(36)}-${(n++).toString(36)}`, ahora });
  return { despertar: (e: EntradaDeDespertar) => proveedor.despertar(e) };
}
