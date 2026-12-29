import { z } from 'zod';

/** Proveedores de IA que el jugador puede elegir (decidido por Isidoro el 29/12/2026: cada jugador usa su propia API key). */
export const PROVEEDORES_IA = ['google', 'anthropic', 'openai', 'compatible'] as const;
export type ProveedorIA = (typeof PROVEEDORES_IA)[number];

export const NOMBRE_DE_PROVEEDOR: Readonly<Record<ProveedorIA, string>> = {
  google: 'Google AI Studio (Gemini)',
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI',
  compatible: 'Compatible con OpenAI (URL propia)',
};

/** Modelos que se sugieren (propuesta: el jugador puede escribir el que quiera; se prueba al guardar). */
export const MODELOS_SUGERIDOS: Readonly<Record<ProveedorIA, readonly string[]>> = {
  google: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
  anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
  openai: ['gpt-5-mini', 'gpt-5'],
  compatible: [],
};

/** Cómo está la IA de un jugador. `sin-credito` y `otro` no pausan el mundo; `invalida` sí, hasta que cargue una key nueva. */
export const EstadoDeIA = z.enum(['ok', 'invalida', 'sin-credito', 'otro']);
export type EstadoDeIA = z.infer<typeof EstadoDeIA>;

/** Lo que la PWA puede leer (`usuarios/{uid}/ia/config`): nunca la key, solo sus últimos caracteres. */
export const ConfigDeIALeida = z.object({
  proveedor: z.enum(PROVEEDORES_IA),
  modelo: z.string(),
  baseUrl: z.string().optional(),
  ultimos4: z.string(),
  estado: EstadoDeIA,
  mensaje: z.string().optional(),
  actualizadoMs: z.number(),
});
export type ConfigDeIALeida = z.infer<typeof ConfigDeIALeida>;

const Modelo = z.string().trim().min(1).max(120).regex(/^[\w.:/@+-]+$/, 'El modelo tiene caracteres que no valen');

/** Pedidos de la PWA a la función `ia` (aparte de `comando`: la key no pasa por el registro de comandos). */
export const PedidoIA = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('guardar'),
    proveedor: z.enum(PROVEEDORES_IA),
    modelo: Modelo,
    clave: z.string().trim().min(8).max(400),
    /** Solo para `compatible`: la dirección base (https), por ejemplo https://openrouter.ai/api/v1. */
    baseUrl: z.string().trim().max(200).optional(),
  }),
  z.object({ tipo: z.literal('borrar') }),
  /** Pregunta si esta cuenta es de administración (puede jugar con la IA de la casa, sin cargar una key). */
  z.object({ tipo: z.literal('estado') }),
]);
export type PedidoIA = z.infer<typeof PedidoIA>;

export const RespuestaIA = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('guardada'), ultimos4: z.string() }),
  z.object({ tipo: z.literal('borrada') }),
  z.object({ tipo: z.literal('estado'), esAdministrador: z.boolean() }),
]);
export type RespuestaIA = z.infer<typeof RespuestaIA>;
