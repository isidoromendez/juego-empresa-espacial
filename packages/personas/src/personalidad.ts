/**
 * La personalidad en palabras: lo único que se le cuenta a la IA sobre cómo es la persona.
 * Los números y los defectos ocultos nunca salen de acá (decidido el 03/12). Es una traducción para el prompt,
 * no una regla de comportamiento: lo que la persona hace con eso lo decide ella.
 */
import type { Defecto, Rasgos } from './personas.js';

const frase = (v: number, alto: string, medio: string, bajo: string): string => (v >= 0.66 ? alto : v >= 0.34 ? medio : bajo);

export function describirRasgos(r: Rasgos): readonly string[] {
  return [
    frase(r.cautela, 'cuida mucho los riesgos', 'mide los riesgos con equilibrio', 'tiende a animarse a lo arriesgado'),
    frase(r.ambicion, 'tiene muchas ganas de crecer', 'tiene una ambición normal', 'se conforma con lo que hay'),
    frase(r.empatia, 'se preocupa mucho por la gente', 'trata correctamente a la gente', 'trata a la gente con sequedad'),
    frase(r.disciplina, 'cuida mucho la plata y las reglas', 'cumple lo razonable', 'se toma las reglas con relajo'),
  ];
}

/** Cómo se nota cada defecto en una entrevista, dicho al pasar y sin nombrarlo. Es la conducta del candidato: lo que cada quien nota de eso lo decide quien lo entrevista. */
export const MANIFESTACIONES_EN_ENTREVISTA: Readonly<Record<Defecto, string>> = {
  temerario: 'Le brillan los ojos cuando habla de los riesgos; no parece medirlos bien.',
  rencoroso: 'Habló con bastante rencor de su último jefe.',
  desorganizado: 'Se hizo un lío con las fechas de su propio currículum.',
  vanidoso: 'Habló mucho de sí mismo y casi nada del equipo.',
  'mentiroso-leve': 'Algunas cosas de su historia no terminan de cerrar; exagera un poco.',
  impuntual: 'Llegó tarde a la entrevista y no se disculpó.',
};

/** Lo que se vio de la persona en una entrevista (sin nombres de defectos), o `null` si no hubo nada para ver. */
export function comoSeMostroEnLaEntrevista(defectos: readonly Defecto[]): string | null {
  return defectos.length ? MANIFESTACIONES_EN_ENTREVISTA[defectos[0]!] : null;
}
