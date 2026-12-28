/**
 * El interés de área de un miembro, escrito por el modelo (etapa 7). Una plantilla genérica puntúa mal contra el
 * clasificador (medido con Decision 2 real): necesita palabras concretas del trabajo. Por eso, al crear el rol, el modelo
 * describe qué hechos del mundo le importan a quien trabaja de ese puesto en ese rubro. Sin tablas: vale para cualquier
 * puesto y rubro. La IA propone, el código dispone: si el modelo falla o contesta algo inválido, queda la plantilla.
 */
import { z } from 'zod';
import { dejaVerSecretos } from './seguridad.js';

export const MAX_LARGO_DE_AREA = 300;
const MIN_LARGO_DE_AREA = 20;

export const MAX_LARGO_DE_FUNCION = 400;
export const FORMATO_DE_AREA = 'Contestá SOLO con un objeto JSON válido: {"interes": string, "funcion": string, "funciones": [string]}.';

export const SalidaDeArea = z.object({ interes: z.string().trim().min(MIN_LARGO_DE_AREA).max(MAX_LARGO_DE_AREA), funcion: z.string().trim().min(MIN_LARGO_DE_AREA).max(MAX_LARGO_DE_FUNCION).optional(), funciones: z.array(z.string().max(60)).max(40).optional() });

export interface PuestoDelRol {
  readonly puesto: string;
  readonly empresa: string;
  readonly rubro: string;
}

export const sistemaDeArea = (): string =>
  [
    'Sos parte del equipo de diseño de un juego de gestión de una empresa espacial, ambientado en el futuro y con ciencia dura.',
    'Te dan un puesto, la empresa y su rubro. Escribí, en primera persona, una lista corrida de los TIPOS de hechos que le importan a quien trabaja de ese puesto, siempre y en general: empezá con "Me importa todo lo que tenga que ver con" y enumerá cinco o seis tipos de hechos del trabajo, con pocas palabras cada uno (cosas que llegan, que se deciden, que se mueven, que se cobran o se pagan, que se atrasan, que se contratan).',
    'Si el puesto es de ayudante, auxiliar o asistente general, sin una especialidad, su interés abarca la marcha de toda la empresa: incluí los pedidos de clientes que llegan o se vencen, la gente y las naves que faltan, los candidatos que llegan a un aviso de empleo, y la plata que entra y sale.',
    'Además escribí "funcion", también en primera persona y en hasta 350 caracteres, según el puesto. (a) Si es de gerente, ayudante o asistente general, sin una especialidad: mi función es hacer andar la empresa entera y decidir por mi cuenta todo lo de la empresa (aceptar los pedidos que se puedan cumplir, gastar y pedir plata, contratar, conseguir naves, combustible); todo eso es mío, no escribas nada de lo que "no me toca", y consulto al dueño solo ante una duda real (algo muy caro, irreversible o contrario a lo que pidió). (b) Si es una especialidad (pilotear, minar, extraer, reparar, prestar plata, alquilar): mi función es esa especialidad. Escribí explícitamente que NO es mío decidir qué pedidos o trabajos acepta la empresa, ni gastar o pedir plata, ni contratar o despedir, ni conseguir naves o combustible: eso lo decide quien lleva la empresa (gerente o dueño); si lo veo y creo que conviene, se lo aviso por mensaje directo al compañero del equipo que lo resuelve (el gerente o asistente), no al jefe o jefa, pero no lo hago yo.',
    'Si te dan funciones del juego, escribí también "funciones": la lista de los NOMBRES, tal cual, de las que son del trabajo de ese puesto (las de la especialidad; y las de la empresa entera solo si es un puesto general). Un puesto general (gerente, ayudante, asistente general) lleva todas.',
    'En "interes" hablá en general y de lo que se repite, no de un día ni de un caso: nada de "hoy", ni anécdotas, ni nombres propios, ni números, ni instrucciones. Usá las palabras concretas que usaría un colega del rubro. Tiene que entrar en 250 caracteres: sé breve.',
  ].join('\n');

export interface FuncionOfrecida {
  readonly nombre: string;
  readonly descripcion: string;
}

export const usuarioDeArea = (r: PuestoDelRol, funciones: readonly FuncionOfrecida[] = []): string =>
  `Puesto: ${r.puesto}\nEmpresa: ${r.empresa}\nRubro: ${r.rubro}${funciones.length ? `\nFunciones del juego que se pueden ofrecer a un miembro (nombre: qué hace):\n${funciones.map((f) => `- ${f.nombre}: ${f.descripcion}`).join('\n')}` : ''}`;

/** El texto de área que sale de la respuesta del modelo, o undefined si no sirve (el llamador usa la plantilla). */
export function areaDeLaSalida(bruta: unknown): string | undefined {
  const p = SalidaDeArea.safeParse(bruta);
  if (!p.success) return undefined;
  return dejaVerSecretos(p.data.interes, []) ? undefined : p.data.interes;
}

/** La función del puesto (qué me toca y qué no) que escribió el modelo, o undefined si no sirve. */
export function funcionDeLaSalida(bruta: unknown): string | undefined {
  const p = SalidaDeArea.safeParse(bruta);
  if (!p.success || !p.data.funcion) return undefined;
  return dejaVerSecretos(p.data.funcion, []) ? undefined : p.data.funcion;
}

/**
 * Qué funciones son del puesto, según el modelo: 'todas' si marcó todas las ofrecidas, la lista (solo nombres que existen) si
 * marcó algunas, (vacía si ninguna es de su puesto), o undefined si no contestó la lista (entonces el miembro conserva el catálogo completo).
 */
export function funcionesDeLaSalida(bruta: unknown, ofrecidas: readonly FuncionOfrecida[]): 'todas' | readonly string[] | undefined {
  const p = SalidaDeArea.safeParse(bruta);
  if (!p.success || !p.data.funciones || ofrecidas.length === 0) return undefined;
  const validas = [...new Set(p.data.funciones.filter((n) => ofrecidas.some((f) => f.nombre === n)))];
  return validas.length >= ofrecidas.length ? 'todas' : validas;
}
