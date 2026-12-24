/**
 * Armado del contexto para que la IA conteste como una persona (docs/arquitectura-backend.md, sección 9).
 * Funciones puras. Lo más estable va primero (las instrucciones), lo más variable al final (la conversación).
 * A la IA se le dice cómo es la persona y cómo es su trato con el dueño, en palabras; los números de la
 * relación nunca salen del motor. La IA solo escribe texto y propone: el motor valida cada propuesta.
 */
import { EMPRESA_DEL_JUGADOR, RRHH_DEL_JUGADOR, type Nucleo } from '@light-delay/motor';
import { MODULOS_DE_OPERACIONES } from '@light-delay/modelo';
import { z } from 'zod';

const ESTADOS: Readonly<Record<string, string>> = {
  'en-tierra': 'en tierra',
  'en-viaje': 'en viaje',
  'en-orbita-lunar': 'en órbita lunar',
  'en-luna': 'en la Luna',
  'en-mantenimiento': 'en mantenimiento',
};

/** Lo único que la persona puede dar por cierto: las naves de la empresa del jugador y su estado. */
export function hechosDelMundo(nucleo: Nucleo, personaId?: string): string {
  const naves = Object.values(nucleo.mundo.activos)
    .filter((a) => a.empresaId === EMPRESA_DEL_JUGADOR)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => `${a.modelo} ${a.matricula} (${ESTADOS[a.estado] ?? a.estado})`);
  const flota = naves.length ? `la flota del jefe es ${naves.join(', ')}` : 'el jefe todavía no tiene naves';
  const avisos = Object.values(nucleo.mundo.avisos ?? {})
    .filter((a) => a.empresaId === EMPRESA_DEL_JUGADOR)
    .map((a) => `aviso de ${a.puesto.toLowerCase()} ${a.estado === 'abierto' ? 'abierto' : 'cerrado'} (${a.recibidos} de ${a.esperados} candidatos recibidos)`);
  const contratacion = avisos.length ? `Contratación: ${avisos.join('; ')}.` : 'Contratación: no hay avisos publicados.';
  // La jefa de RRHH es la que recibe a los candidatos: sabe quiénes son, qué piden y lo que informó de cada uno.
  const candidatos = personaId === RRHH_DEL_JUGADOR.id ? Object.values(nucleo.mundo.personas)
    .filter((c) => c.candidatura?.empresaId === EMPRESA_DEL_JUGADOR && c.candidatura.sueldoPedido !== undefined)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => `${c.nombre} (${c.puesto.toLowerCase()}, pide ${c.candidatura!.sueldoPedido} por mes; ${c.candidatura!.informe ? `tu informe al jefe: "${c.candidatura!.informe.slice(0, 300)}"` : 'todavía no te pidió el informe, así que no tenés una impresión para contar'})`) : [];
  const postulantes = candidatos.length ? ` Candidatos en la lista del jefe: ${candidatos.join('; ')}.` : '';
  return `${flota}. ${contratacion}${postulantes} No hay otros cargueros, lanzamientos ni cargas programados en este momento.`;
}

export const EsquemaEcosistema = z.object({
  orbital: z.string(),
  selene: z.object({ empresa: z.string(), jefa: z.string() }),
});
export const FORMATO_ECOSISTEMA = 'Contestá SOLO con un objeto JSON válido: {"orbital": string, "selene": {"empresa": string, "jefa": string}}.';

export const SISTEMA_ECOSISTEMA = [
  'Inventás los nombres del entorno de una empresa espacial en un juego de ciencia ficción dura ambientado en el futuro cercano.',
  'Necesito: el nombre de una empresa de transporte orbital (competencia amistosa), el nombre de una empresa de minería lunar (cliente) y el nombre y apellido de su jefa de planta.',
  'Los nombres deben ser creíbles, variados y en castellano o internacionales; sin personajes famosos ni marcas reales. Cada texto tiene a lo sumo 40 caracteres y no usa símbolos raros.',
  'Las dos empresas deben tener nombres distintos entre sí y distintos de la empresa del jugador.',
].join('\n');

export const usuarioParaEcosistema = (nombreEmpresa: string, rubro: string): string => `Empresa del jugador: ${nombreEmpresa}. Rubro: ${rubro}.`;

export const EsquemaPlantilla = z.object({
  nombres: z.object({ trabajo: z.string(), trabajos: z.string(), activo: z.string(), activos: z.string() }),
  modulos: z.array(z.string()),
  tiposDeTrabajo: z.array(z.string()),
});
export const FORMATO_PLANTILLA =
  'Contestá SOLO con un objeto JSON válido: {"nombres": {"trabajo": string, "trabajos": string, "activo": string, "activos": string}, "modulos": string[], "tiposDeTrabajo": string[]}.';

export const SISTEMA_PLANTILLA = [
  'Armás la plantilla de una empresa espacial de un juego de ciencia ficción dura. Elegís del catálogo cerrado, no inventás pantallas.',
  `Módulos permitidos (elegí de 2 a 5, en orden de importancia): ${MODULOS_DE_OPERACIONES.join(', ')}.`,
  'Nombres: cómo se llama en ese rubro un trabajo (ej.: viaje, orden, campaña), en singular y plural, y un activo (ej.: nave, bahía, excavadora), en singular y plural. Minúsculas, hasta 30 caracteres.',
  'tiposDeTrabajo: de 2 a 4 tipos de trabajo típicos del rubro, cortos.',
].join('\n');

export const usuarioParaPlantilla = (nombreEmpresa: string, rubro: string): string => `Empresa del jugador: ${nombreEmpresa}. Rubro: ${rubro}.`;
