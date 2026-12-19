/**
 * La personalidad en palabras: lo único que se le cuenta a la IA sobre cómo es la persona.
 * Los números y los defectos ocultos nunca salen de acá (decidido el 03/12). Es una traducción para el prompt,
 * no una regla de comportamiento: lo que la persona hace con eso lo decide ella.
 */
import type { Rasgos } from './personas.js';

const frase = (v: number, alto: string, medio: string, bajo: string): string => (v >= 0.66 ? alto : v >= 0.34 ? medio : bajo);

export function describirRasgos(r: Rasgos): readonly string[] {
  return [
    frase(r.cautela, 'es muy cuidadosa con los riesgos', 'mide los riesgos con equilibrio', 'tiende a animarse a lo arriesgado'),
    frase(r.ambicion, 'tiene muchas ganas de crecer', 'tiene una ambición normal', 'se conforma con lo que hay'),
    frase(r.empatia, 'se preocupa mucho por la gente', 'es correcta con la gente', 'es más bien seca con la gente'),
    frase(r.disciplina, 'es muy prolija con la plata y las reglas', 'cumple lo razonable', 'es relajada con las reglas'),
  ];
}
