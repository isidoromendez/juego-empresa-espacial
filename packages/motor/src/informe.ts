/**
 * Informe de RRHH sobre un candidato (etapa 5.2). El motor decide qué se entera RRHH:
 * si es buena en lo suyo (según sus rasgos) insinúa el defecto oculto del candidato, con palabras
 * y sin nombrarlo; si no, no nota nada. La IA solo redacta ese contenido: nunca ve los rasgos ni los
 * defectos del candidato, así no puede filtrarlos. Funciones puras.
 */
import type { Nucleo, Persona } from './nucleo.js';
import type { Defecto } from '@light-delay/personas';

/** (propuesta) Desde esta agudeza (promedio de empatía y disciplina) RRHH capta el defecto. */
export const AGUDEZA_PARA_NOTAR = 0.55;

/** Cómo se nota cada defecto en una entrevista, dicho al pasar. */
export const PISTAS: Readonly<Record<Defecto, string>> = {
  temerario: 'Le brillan los ojos cuando habla de los riesgos; no me quedó claro que los mida bien.',
  rencoroso: 'Habló con bastante rencor de su último jefe.',
  desorganizado: 'Se hizo un lío con las fechas de su propio currículum.',
  vanidoso: 'Habló mucho de sí mismo y casi nada del equipo.',
  'mentiroso-leve': 'Algunas cosas de su historia no terminaron de cerrarme; exagera un poco.',
  impuntual: 'Llegó tarde a la entrevista y no se disculpó.',
};

export const agudezaDeRRHH = (rrhh: Persona): number => (rrhh.rasgos.empatia + rrhh.rasgos.disciplina) / 2;

export interface HechosDelInforme {
  readonly candidato: string;
  readonly puesto: string;
  readonly sueldoPedido: number;
  /** Lo que RRHH percibió del defecto, en palabras, o `null` si no notó nada. */
  readonly pista: string | null;
}

/** Qué sabe RRHH del candidato. Lanza si no existe o no es candidato de esa empresa. */
export function hechosDelInforme(nucleo: Nucleo, empresaId: string, candidatoId: string, rrhhId: string): HechosDelInforme {
  const c = nucleo.mundo.personas[candidatoId];
  const rrhh = nucleo.mundo.personas[rrhhId];
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) throw new RangeError('Ese candidato no existe.');
  if (!rrhh || rrhh.empresaId !== empresaId) throw new RangeError('La empresa no tiene RRHH.');
  const nota = agudezaDeRRHH(rrhh) >= AGUDEZA_PARA_NOTAR && c.defectos.length > 0;
  return { candidato: c.nombre, puesto: c.puesto, sueldoPedido: c.candidatura.sueldoPedido, pista: nota ? PISTAS[c.defectos[0]!] : null };
}

/** Informe de plantilla (si la IA no está o falla). */
export function informeBase(h: HechosDelInforme): string {
  const cierre = h.pista ?? 'En la entrevista no noté nada que me preocupe.';
  return `${h.candidato} se postuló como ${h.puesto.toLowerCase()} y pide ${h.sueldoPedido} por mes. ${cierre}`;
}

/** Guarda el informe en el candidato. Si ya tenía uno, no lo pisa. */
export function guardarInforme(nucleo: Nucleo, candidatoId: string, texto: string): Nucleo {
  const c = nucleo.mundo.personas[candidatoId];
  if (!c?.candidatura || c.candidatura.informe !== undefined) return nucleo;
  const actualizado: Persona = { ...c, candidatura: { ...c.candidatura, informe: texto } };
  return { ...nucleo, mundo: { ...nucleo.mundo, personas: { ...nucleo.mundo.personas, [candidatoId]: actualizado } } };
}
