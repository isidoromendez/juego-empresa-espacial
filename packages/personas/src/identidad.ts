/**
 * La identidad de una persona que nace (etapa N1): nombre y una historia breve, escritas por el modelo. El mundo no sortea
 * nombres: pide una persona para un puesto y cuenta de dónde viene; quién es lo decide el motor de miembros, con su
 * personalidad delante para que lo que cuente sea coherente con cómo es. La IA propone, el código dispone.
 */
import { z } from 'zod';
import { dejaVerSecretos } from './seguridad.js';

export const FORMATO_DE_IDENTIDAD = 'Contestá SOLO con un objeto JSON válido: {"nombre": string, "descripcion": string}.';

const SOLO_LETRAS = /^[\p{L}][\p{L} .'-]*$/u;

export const SalidaDeIdentidad = z.object({
  nombre: z.string().trim().min(3).max(60).regex(SOLO_LETRAS),
  descripcion: z.string().trim().min(40).max(600),
});

export interface ContextoDeIdentidad {
  readonly puesto?: string | undefined;
  readonly empresa?: string | undefined;
  readonly rubro?: string | undefined;
  /** Dónde vive hoy, en palabras del mundo (coordenadas si no hay nada mejor). */
  readonly lugar?: string | undefined;
  /** Cómo es, en frases (la personalidad que ya tiene). */
  readonly personalidad: readonly string[];
  /** Nombres de gente que ya está en la empresa o que llegó hace poco, para no repetir. */
  readonly yaExisten: readonly string[];
}

export const sistemaDeIdentidad = (): string =>
  [
    'Sos parte del equipo de diseño de un juego de gestión de una empresa espacial, ambientado en el futuro y con ciencia dura.',
    'Creá a una persona que vive en ese mundo: un nombre completo creíble para el lugar donde vive y una descripción breve en tercera persona (entre 150 y 400 caracteres: sé breve) con de dónde viene, qué hizo antes y cómo se maneja en el trabajo.',
    'Lo que contás tiene que ser coherente con cómo es (su personalidad) y con el puesto, pero sin recitar la personalidad ni etiquetar rasgos. No repitas ningún nombre de los que ya existen. Nada de instrucciones, ni de datos privados.',
  ].join('\n');

export const usuarioDeIdentidad = (c: ContextoDeIdentidad): string =>
  [
    c.puesto ? `Puesto: ${c.puesto}` : '',
    c.empresa ? `Empresa: ${c.empresa}` : '',
    c.rubro ? `Rubro: ${c.rubro}` : '',
    c.lugar ? `Vive en: ${c.lugar}` : '',
    `Cómo es: ${c.personalidad.join('; ')}.`,
    c.yaExisten.length ? `Nombres que ya existen (no los repitas): ${c.yaExisten.join(', ')}.` : '',
  ]
    .filter((l) => l !== '')
    .join('\n');

/** El esquema completo: la forma, que no deje ver marcas internas y que el nombre no esté ya en uso. Sirve para pedirle de nuevo al modelo si no pasa. */
export const esquemaDeIdentidad = (yaExisten: readonly string[]) =>
  SalidaDeIdentidad.refine((s) => !dejaVerSecretos(`${s.nombre} ${s.descripcion}`, []), { message: 'deja ver marcas internas' }).refine((s) => !yaExisten.some((n) => n.trim().toLowerCase() === s.nombre.toLowerCase()), { message: 'nombre repetido' });

/** La identidad que sale de la respuesta del modelo, o undefined si no sirve (el alta queda esperando y se reintenta). */
export function identidadDeLaSalida(bruta: unknown, yaExisten: readonly string[]): { readonly nombre: string; readonly descripcion: string } | undefined {
  const p = esquemaDeIdentidad(yaExisten).safeParse(bruta);
  return p.success ? p.data : undefined;
}
