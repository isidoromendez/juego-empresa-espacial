/**
 * Mensajes entre compañeros de equipo (Isidoro, 28/12/2026: los miembros se hablan entre ellos, no solo con el dueño).
 * El motor solo valida: los dos tienen que ser de la empresa y personas distintas. A quién le toca resolver lo que dice
 * el mensaje lo decide quien lo recibe, como persona. El mensaje llega a la bandeja del compañero como un evento dirigido.
 */
import type { Nucleo } from './nucleo.js';
import { type ResultadoDeDecision, puedeActuarEn } from './operaciones.js';

export const LARGO_MAXIMO_DEL_MENSAJE_A_COMPANERO = 400;

export function escribirACompaneroDespierto(nucleo: Nucleo, empresaId: string, personaId: string, companeroId: string, texto: string): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const de = nucleo.mundo.personas[personaId];
  const para = nucleo.mundo.personas[companeroId];
  if (companeroId === personaId) return no('No te podés escribir a vos mismo.');
  if (!para || para.candidatura || para.empresaId !== empresaId) return no('Esa persona no es del equipo.');
  const limpio = texto.replace(/\s+/g, ' ').trim().slice(0, LARGO_MAXIMO_DEL_MENSAJE_A_COMPANERO);
  if (limpio.length < 3) return no('El mensaje quedó vacío.');
  const quien = `${de?.nombre ?? 'Un compañero'}${de?.puesto ? ` (${de.puesto})` : ''}`;
  return { nucleo, salidas: [{ tipo: 'mensaje-de-companero', datos: { empresaId, personaId, paraPersonaId: companeroId, texto: `${quien} te escribe: ${limpio}`, mensaje: limpio } }], aplicada: true };
}
