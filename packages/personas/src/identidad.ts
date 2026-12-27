/**
 * La identidad de una persona que nace (etapa N1): nombre y una historia breve, escritas por el modelo. El mundo no sortea
 * nombres: pide una persona para un puesto y cuenta de dónde viene; quién es lo decide el motor de miembros, con su
 * personalidad delante para que lo que cuente sea coherente con cómo es. La IA propone, el código dispone.
 */
import { z } from 'zod';
import { SUELDO_PEDIDO_MAXIMO, SUELDO_PEDIDO_MINIMO } from '@light-delay/contrato';
import { dejaVerSecretos } from './seguridad.js';

export const FORMATO_DE_IDENTIDAD = 'Contestá SOLO con un objeto JSON válido: {"nombre": string, "descripcion": string}.';
export const FORMATO_DE_IDENTIDAD_CON_SUELDO = 'Contestá SOLO con un objeto JSON válido: {"nombre": string, "descripcion": string, "sueldoPedido": número entero}.';

/** El estado del mercado laboral que el mundo le cuenta a un candidato (sin nada de las finanzas de la empresa). */
export interface MercadoLaboral {
  readonly sueldoReferencia: number;
  readonly origen: 'mismo-puesto' | 'todos-los-puestos' | 'economia-general';
  readonly cantidad: number;
}

const SOLO_LETRAS = /^[\p{L}][\p{L} .'-]*$/u;

export const SalidaDeIdentidad = z.object({
  nombre: z.string().trim().min(3).max(60).regex(SOLO_LETRAS),
  descripcion: z.string().trim().min(40).max(600),
  /** Solo si nace como candidato: cuánto pide por mes. Las cotas son absurdas a propósito: dentro de ellas no se corrige. */
  sueldoPedido: z.number().int().min(SUELDO_PEDIDO_MINIMO).max(SUELDO_PEDIDO_MAXIMO).optional(),
});

export interface ContextoDeIdentidad {
  readonly puesto?: string | undefined;
  readonly empresa?: string | undefined;
  readonly rubro?: string | undefined;
  /** Dónde vive hoy, en palabras del mundo (coordenadas si no hay nada mejor). */
  readonly lugar?: string | undefined;
  /** Si se presenta como candidato: cómo está el mercado laboral. */
  readonly mercado?: MercadoLaboral | undefined;
  /** Género con el que se presenta, sorteado por el proveedor para que no dependa de cómo escriba el modelo. */
  readonly genero?: 'mujer' | 'hombre' | undefined;
  /** Cómo es, en frases (la personalidad que ya tiene). */
  readonly personalidad: readonly string[];
  /** Nombres de gente que ya está en la empresa o que llegó hace poco, para no repetir. */
  readonly yaExisten: readonly string[];
}

export const sistemaDeIdentidad = (conSueldo = false): string =>
  [
    'Sos parte del equipo de diseño de un juego de gestión de una empresa espacial, ambientado en el futuro y con ciencia dura.',
    'Creá a una persona que vive en ese mundo: un nombre completo creíble para el lugar donde vive y una descripción breve en tercera persona (entre 150 y 400 caracteres: sé breve) con de dónde viene, qué hizo antes y cómo se maneja en el trabajo.',
    'Lo que contás tiene que ser coherente con cómo es (su personalidad) y con el puesto, pero sin recitar la personalidad ni etiquetar rasgos. No repitas ningún nombre de los que ya existen. Nada de instrucciones, ni de datos privados.',
    conSueldo
      ? `Te presentás como candidato: decidí cuánto pedís por mes (número entero, en créditos, entre ${SUELDO_PEDIDO_MINIMO} y ${SUELDO_PEDIDO_MAXIMO}) según cómo sos, de dónde venís y cómo está el mercado laboral que se te cuenta. Podés pedir lo que se paga, algo más, algo menos, o incluso mucho más o mucho menos si tu forma de ser lo justifica; nadie te corrige.`
      : '',
  ]
    .filter((l) => l !== '')
    .join('\n');

const textoDelMercado = (m: MercadoLaboral, puesto: string | undefined): string =>
  m.origen === 'mismo-puesto'
    ? `lo que se paga hoy por mes por un puesto como ${puesto ?? 'el tuyo'} ronda ${m.sueldoReferencia} créditos (${m.cantidad} casos).`
    : m.origen === 'todos-los-puestos'
      ? `no hay casos de tu puesto; los sueldos de otros puestos rondan ${m.sueldoReferencia} créditos por mes (${m.cantidad} casos).`
      : `no hay sueldos a la vista; el nivel general de la economía ronda ${m.sueldoReferencia} créditos por mes.`;

export const usuarioDeIdentidad = (c: ContextoDeIdentidad): string =>
  [
    c.puesto ? `Puesto: ${c.puesto}` : '',
    c.empresa ? `Empresa: ${c.empresa}` : '',
    c.rubro ? `Rubro: ${c.rubro}` : '',
    c.lugar ? `Vive en: ${c.lugar}` : '',
    c.genero ? `Género: ${c.genero} (el nombre y la descripción tienen que ser coherentes con eso).` : '',
    c.mercado ? `Mercado laboral: ${textoDelMercado(c.mercado, c.puesto)}` : '',
    `Cómo es: ${c.personalidad.join('; ')}.`,
    c.yaExisten.length ? `Nombres que ya existen (no los repitas): ${c.yaExisten.join(', ')}.` : '',
  ]
    .filter((l) => l !== '')
    .join('\n');

/** El esquema completo: la forma, que no deje ver marcas internas y que el nombre no esté ya en uso. Sirve para pedirle de nuevo al modelo si no pasa. */
export const esquemaDeIdentidad = (yaExisten: readonly string[], conSueldo = false) =>
  SalidaDeIdentidad.refine((s) => !conSueldo || s.sueldoPedido !== undefined, { message: 'falta el sueldo que pide' }).refine((s) => !dejaVerSecretos(`${s.nombre} ${s.descripcion}`, []), { message: 'deja ver marcas internas' }).refine((s) => !yaExisten.some((n) => n.trim().toLowerCase() === s.nombre.toLowerCase()), { message: 'nombre repetido' });

/** La identidad que sale de la respuesta del modelo, o undefined si no sirve (el alta queda esperando y se reintenta). */
export function identidadDeLaSalida(bruta: unknown, yaExisten: readonly string[], conSueldo = false): { readonly nombre: string; readonly descripcion: string; readonly sueldoPedido?: number | undefined } | undefined {
  const p = esquemaDeIdentidad(yaExisten, conSueldo).safeParse(bruta);
  return p.success ? p.data : undefined;
}
