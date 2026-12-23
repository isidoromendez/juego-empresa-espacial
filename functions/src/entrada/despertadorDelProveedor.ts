/**
 * Conecta el puerto `Despertador` del juego con el proveedor de personas real y le da su modelo de lenguaje (Gemini).
 * Es parte de `entrada`: la única pieza que conoce a los dos módulos.
 */
import { z } from 'zod';
import type { EntradaDeDespertar } from '@light-delay/contrato';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import type { Despertador } from '../juego/puertos/despertador.js';
import type { Reflexionador } from '../juego/puertos/reflexionador.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import type { ModeloDeLenguaje } from '../personas/puertos/modeloDeLenguaje.js';
import type { RepositorioDePersonas } from '../personas/puertos/repositorioDePersonas.js';

const FORMATO_DE_DESPERTAR =
  'Contestá SOLO con un objeto JSON válido, sin texto alrededor. Todos los campos son opcionales: ' +
  '{"mensaje":{"para":string,"texto":string},"accion":{"funcion":string,"argumentos":{...}},"preguntaAlDueno":{"pregunta":string},"pideDespertarEnMs":number,"guardarRecuerdo":{"texto":string},"guardarCriterio":{"texto":string,"estructura":{...}},"guardarCostumbre":{"texto":string,"estructura":{...}},"ajustarRelacion":{"confianza":number,"lealtad":number,"roces":number},"anotarInteres":{"texto":string,"venceEnDias":number},"bajarInteres":{"id":string}}. ' +
  'Una acción o una pregunta, no las dos.';

export const modeloDeLenguajeSobre = (modelo: ModeloIA): ModeloDeLenguaje => ({
  generar: async (p) => (await modelo.generar({ tarea: 'responder', sistema: p.sistema, usuario: p.usuario, esquema: z.unknown(), limiteTokensSalida: p.limiteTokensSalida, formatoJson: p.formato ?? FORMATO_DE_DESPERTAR })).salida,
});

/** El proveedor de personas real, con su almacenamiento y su modelo de lenguaje. */
export function proveedorDePersonas(repo: RepositorioDePersonas, modelo: ModeloIA, ahora: () => number): ProveedorDePersonas {
  let n = 0;
  return new ProveedorDePersonas({ repo, modelo: modeloDeLenguajeSobre(modelo), nuevoId: () => `p-${ahora().toString(36)}-${(n++).toString(36)}`, ahora });
}

export function despertadorDelProveedor(repo: RepositorioDePersonas, modelo: ModeloIA, ahora: () => number): Despertador {
  const proveedor = proveedorDePersonas(repo, modelo, ahora);
  return { despertar: (e: EntradaDeDespertar) => proveedor.despertar(e) };
}

/** Lo que el juego usa para la reflexión periódica: el contrato, nada más. */
export function reflexionadorDelProveedor(repo: RepositorioDePersonas, modelo: ModeloIA, ahora: () => number): Reflexionador {
  const proveedor = proveedorDePersonas(repo, modelo, ahora);
  return { reflexionDebida: (e) => proveedor.reflexionDebida(e), reflexionar: (e) => proveedor.reflexionar(e) };
}
