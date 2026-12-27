/**
 * Hablar con los contactos de las organizaciones simuladas (decidido por Isidoro el 27/12/2026): un miembro les escribe por iniciativa
 * propia (según su puesto y su personalidad, no por una regla) y el contacto, que es una persona como cualquiera, contesta con sus
 * palabras. Si el contacto quiere, cambia lo que paga un pedido abierto de su organización: así se regatea, y cuánto cede lo decide
 * cada persona. El motor solo valida que sea de quien dice ser, que el pedido siga abierto y que el monto tenga sentido.
 */
import { MAX_CAMBIOS_DE_PAGO_POR_PEDIDO, MAX_LARGO_DE_MENSAJE_A_CONTACTO, MAX_MENSAJES_A_CONTACTOS_PENDIENTES, PAGO_MAXIMO_DE_UN_PEDIDO } from '@light-delay/contrato';
import { type Manejador, agendar } from './agenda.js';
import { llegadaEntre } from './comunicaciones.js';
import type { DatosMundo, MensajeAContacto, Nucleo, Persona } from './nucleo.js';
import { type ResultadoDeDecision, puedeActuarEn } from './operaciones.js';

/** Marca en la agenda cuándo le llega un mensaje al contacto: solo despierta al mundo en esa hora para que la capa de entrada le dé la palabra. */
export const MENSAJE_A_CONTACTO = 'mensaje-a-contacto';
export const manejadorMensajeAContacto: Manejador<DatosMundo> = ({ mundo, azar }) => ({ mundo, azar });

/** ¿Es un contacto de una organización simulada (una persona sin dueño humano, que no es candidata)? */
export const esContactoSimulado = (nucleo: Nucleo, p: Persona | undefined): p is Persona =>
  !!p && !p.candidatura && p.empresaId !== null && nucleo.mundo.empresas[p.empresaId]?.duenoUid === null;

/** Los contactos con los que un miembro puede hablar. */
export const contactosSimulados = (nucleo: Nucleo): readonly Persona[] =>
  Object.values(nucleo.mundo.personas).filter((p) => esContactoSimulado(nucleo, p)).sort((a, b) => a.id.localeCompare(b.id));

export function escribirAlContactoDespierto(nucleo: Nucleo, empresaId: string, personaId: string, contactoId: string, texto: string, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const contacto = nucleo.mundo.personas[contactoId];
  if (!esContactoSimulado(nucleo, contacto)) return no('Esa persona no es un contacto con el que se pueda hablar.');
  const limpio = texto.trim().slice(0, MAX_LARGO_DE_MENSAJE_A_CONTACTO);
  if (!limpio) return no('El mensaje está vacío.');
  const pendientes = nucleo.mundo.mensajesAContactos ?? [];
  if (pendientes.length >= MAX_MENSAJES_A_CONTACTOS_PENDIENTES) return no('Ya hay muchos mensajes esperando respuesta: hay que esperar a que contesten.');
  const id = `mc:${personaId}:${contactoId}:${ahoraMs}`;
  if (pendientes.some((m) => m.id === id)) return no('Ese mensaje ya salió.');
  const mensaje: MensajeAContacto = { id, empresaId, deId: personaId, aId: contactoId, texto: limpio, enMs: ahoraMs, llegaMs: llegadaEntre(nucleo, personaId, contactoId, ahoraMs) };
  return {
    nucleo: agendar({ ...nucleo, mundo: { ...nucleo.mundo, mensajesAContactos: [...pendientes, mensaje] } }, [{ en: Math.max(mensaje.llegaMs, nucleo.avanzadoHasta), tipo: MENSAJE_A_CONTACTO, datos: { mensajeId: id } }]),
    salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que: 'le-escribio-a-un-contacto', contactoId } }],
    aplicada: true,
  };
}

/** El mensaje ya fue contestado (o no se pudo): sale de la lista de pendientes. */
export function sinElMensajeAContacto(nucleo: Nucleo, id: string): Nucleo {
  const resto = (nucleo.mundo.mensajesAContactos ?? []).filter((m) => m.id !== id);
  return { ...nucleo, mundo: { ...nucleo.mundo, mensajesAContactos: resto } };
}

/** El contacto cambia lo que paga un pedido abierto de su organización (acepta una contraoferta o propone la suya). */
export function fijarPagoDelPedidoDeContacto(nucleo: Nucleo, contactoId: string, pedidoId: string, pago: number, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  const contacto = nucleo.mundo.personas[contactoId];
  const pedido = nucleo.mundo.pedidos?.[pedidoId];
  if (!esContactoSimulado(nucleo, contacto) || !pedido) return no('No existe ese pedido.');
  if (pedido.clienteId !== contacto.empresaId) return no('Ese pedido no es de la organización del contacto.');
  if (pedido.estado !== 'abierto' || pedido.venceMs <= ahoraMs) return no('El pedido ya no está abierto.');
  const nuevo = Math.round(pago);
  if (!Number.isFinite(nuevo) || nuevo < 1 || nuevo > PAGO_MAXIMO_DE_UN_PEDIDO) return no(`El pago tiene que estar entre 1 y ${PAGO_MAXIMO_DE_UN_PEDIDO} créditos.`);
  if ((pedido.cambiosDePago ?? 0) >= MAX_CAMBIOS_DE_PAGO_POR_PEDIDO) return no('El pedido ya se renegoció demasiadas veces.');
  if (nuevo === pedido.pago) return no('El pago ya es ese.');
  const cambiado = { ...pedido, pago: nuevo, cambiosDePago: (pedido.cambiosDePago ?? 0) + 1 };
  return {
    nucleo: { ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...nucleo.mundo.pedidos, [pedidoId]: cambiado } } },
    salidas: [{ tipo: 'pago-de-pedido-cambiado', datos: { pedidoId, empresaId: pedido.empresaId, antes: pedido.pago, ahora: nuevo, contactoId } }],
    aplicada: true,
  };
}
