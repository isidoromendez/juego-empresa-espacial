/**
 * Informe sobre un candidato. Lo escribe un miembro despertado con sus palabras (acción `informe-del-candidato`); el motor
 * solo lo guarda y no lo pisa. Qué nota de la entrevista y cómo lo cuenta lo decide quien lo escribe, según quién es. La IA
 * nunca ve los rasgos ni los defectos del candidato, solo lo que se vio. Funciones puras.
 */
import type { Nucleo, Persona } from './nucleo.js';

/** Guarda el informe en el candidato. Si ya tenía uno, no lo pisa. */
export function guardarInforme(nucleo: Nucleo, candidatoId: string, texto: string): Nucleo {
  const c = nucleo.mundo.personas[candidatoId];
  if (!c?.candidatura || c.candidatura.informe !== undefined) return nucleo;
  const actualizado: Persona = { ...c, candidatura: { ...c.candidatura, informe: texto } };
  return { ...nucleo, mundo: { ...nucleo.mundo, personas: { ...nucleo.mundo.personas, [candidatoId]: actualizado } } };
}
