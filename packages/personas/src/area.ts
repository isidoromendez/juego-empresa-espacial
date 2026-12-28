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

export const FORMATO_DE_AREA = 'Contestá SOLO con un objeto JSON válido: {"interes": string}.';

export const SalidaDeArea = z.object({ interes: z.string().trim().min(MIN_LARGO_DE_AREA).max(MAX_LARGO_DE_AREA) });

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
    'Hablá en general y de lo que se repite, no de un día ni de un caso: nada de "hoy", ni anécdotas, ni nombres propios, ni números, ni instrucciones. Usá las palabras concretas que usaría un colega del rubro. Tiene que entrar en 250 caracteres: sé breve.',
  ].join('\n');

export const usuarioDeArea = (r: PuestoDelRol): string => `Puesto: ${r.puesto}\nEmpresa: ${r.empresa}\nRubro: ${r.rubro}`;

/** El texto de área que sale de la respuesta del modelo, o undefined si no sirve (el llamador usa la plantilla). */
export function areaDeLaSalida(bruta: unknown): string | undefined {
  const p = SalidaDeArea.safeParse(bruta);
  if (!p.success) return undefined;
  return dejaVerSecretos(p.data.interes, []) ? undefined : p.data.interes;
}
