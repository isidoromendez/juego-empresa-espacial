/**
 * Informe de RRHH sobre un candidato (etapa 5.2). El motor solo junta los hechos: quién es, qué puesto y cuánto pide, y
 * lo que se vio en la entrevista si hubo algo (lo aporta el proveedor de personas). Qué nota RRHH de eso, y cómo lo
 * cuenta, lo decide ella según quién es: no hay umbral de agudeza ni cuentas con sus rasgos. La IA nunca ve los rasgos ni
 * los defectos del candidato. Funciones puras.
 */
import type { Nucleo, Persona } from './nucleo.js';

export interface HechosDelInforme {
  readonly candidato: string;
  readonly puesto: string;
  readonly sueldoPedido: number;
  /** Lo que se vio del candidato en la entrevista, en palabras, o `null` si no hubo nada para ver. */
  readonly entrevista: string | null;
}

/** Qué sabe RRHH del candidato. Lanza si no existe o no es candidato de esa empresa. */
export function hechosDelInforme(nucleo: Nucleo, empresaId: string, candidatoId: string, rrhhId: string, entrevista: string | null = null): HechosDelInforme {
  const c = nucleo.mundo.personas[candidatoId];
  const rrhh = nucleo.mundo.personas[rrhhId];
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) throw new RangeError('Ese candidato no existe.');
  if (!rrhh || rrhh.empresaId !== empresaId) throw new RangeError('La empresa no tiene RRHH.');
  if (c.candidatura.sueldoPedido === undefined) throw new RangeError('Ese candidato todavía no terminó de presentarse.');
  return { candidato: c.nombre, puesto: c.puesto, sueldoPedido: c.candidatura.sueldoPedido, entrevista };
}

/** Los datos escuetos del candidato (si la IA no está o falla): sin opinión, que es de RRHH. */
export function informeBase(h: HechosDelInforme): string {
  return `${h.candidato} se postuló como ${h.puesto.toLowerCase()} y pide ${h.sueldoPedido} por mes. Todavía no tengo una impresión para darte.`;
}

/** Guarda el informe en el candidato. Si ya tenía uno, no lo pisa. */
export function guardarInforme(nucleo: Nucleo, candidatoId: string, texto: string): Nucleo {
  const c = nucleo.mundo.personas[candidatoId];
  if (!c?.candidatura || c.candidatura.informe !== undefined) return nucleo;
  const actualizado: Persona = { ...c, candidatura: { ...c.candidatura, informe: texto } };
  return { ...nucleo, mundo: { ...nucleo.mundo, personas: { ...nucleo.mundo.personas, [candidatoId]: actualizado } } };
}
