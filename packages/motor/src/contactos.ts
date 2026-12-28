/**
 * Hablar con los contactos de las organizaciones simuladas (decidido por Isidoro el 27/12/2026): un miembro les escribe por iniciativa
 * propia (según su puesto y su personalidad, no por una regla) y el contacto, que es una persona como cualquiera, contesta con sus
 * palabras. Si el contacto quiere, cambia lo que paga un pedido abierto de su organización: así se regatea, y cuánto cede lo decide
 * cada persona. El motor solo valida que sea de quien dice ser, que el pedido siga abierto y que el monto tenga sentido.
 */
import { MAX_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS, MAX_NOTAS_DE_CONTACTO, MIN_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS, PRIMERA_INICIATIVA_DE_CONTACTO_MAX_MS, MAX_CAMBIOS_DE_PAGO_POR_PEDIDO, MAX_LARGO_DE_MENSAJE_A_CONTACTO, MAX_MENSAJES_A_CONTACTOS_PENDIENTES, PAGO_MAXIMO_DE_UN_PEDIDO } from '@light-delay/contrato';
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

/** Un contacto le escribe a otro por su cuenta (decidido por Isidoro el 27/12/2026): cada par tiene su canal privado. Quién, cuándo y qué lo decide cada persona. */
export function escribirEntreContactos(nucleo: Nucleo, deId: string, aId: string, texto: string, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  const de = nucleo.mundo.personas[deId];
  const a = nucleo.mundo.personas[aId];
  if (!esContactoSimulado(nucleo, de) || !esContactoSimulado(nucleo, a)) return no('Los dos tienen que ser contactos de organizaciones.');
  if (deId === aId) return no('No se puede escribir a uno mismo.');
  const limpio = texto.trim().slice(0, MAX_LARGO_DE_MENSAJE_A_CONTACTO);
  if (!limpio) return no('El mensaje está vacío.');
  const pendientes = nucleo.mundo.mensajesAContactos ?? [];
  if (pendientes.length >= MAX_MENSAJES_A_CONTACTOS_PENDIENTES) return no('Ya hay muchos mensajes esperando respuesta: hay que esperar a que contesten.');
  const id = `mc:${deId}:${aId}:${ahoraMs}`;
  if (pendientes.some((m) => m.id === id)) return no('Ese mensaje ya salió.');
  const mensaje: MensajeAContacto = { id, empresaId: de.empresaId ?? '', deId, aId, texto: limpio, enMs: ahoraMs, llegaMs: llegadaEntre(nucleo, deId, aId, ahoraMs) };
  return {
    nucleo: agendar({ ...nucleo, mundo: { ...nucleo.mundo, mensajesAContactos: [...pendientes, mensaje] } }, [{ en: Math.max(mensaje.llegaMs, nucleo.avanzadoHasta), tipo: MENSAJE_A_CONTACTO, datos: { mensajeId: id } }]),
    salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId: de.empresaId ?? '', personaId: deId, que: 'le-escribio-a-un-contacto', contactoId: aId } }],
    aplicada: true,
  };
}

/** Número estable entre 0 y 1 a partir de un texto: reparte los primeros despertares sin usar el azar global. */
function fraccion(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

const conMarca = (n: Nucleo, enMs: number, contactoId: string): Nucleo => agendar(n, [{ en: Math.max(enMs, n.avanzadoHasta), tipo: MENSAJE_A_CONTACTO, datos: { iniciativa: contactoId } }]);

/** A los contactos que todavía no tienen despertar propio se les sortea el primero (entre 1 día y unos días), repartido por persona. */
export function sembrarIniciativasDeContactos(nucleo: Nucleo, ahoraMs: number): Nucleo {
  let n = nucleo;
  const previas = nucleo.mundo.iniciativaDeContactos ?? {};
  const nuevas: Record<string, { proximoMs: number; notas: readonly string[] }> = { ...previas };
  let cambio = false;
  for (const c of contactosSimulados(nucleo)) {
    if (nuevas[c.id]) continue;
    const espera = 86_400_000 + Math.floor(fraccion(c.id) * (PRIMERA_INICIATIVA_DE_CONTACTO_MAX_MS - 86_400_000));
    nuevas[c.id] = { proximoMs: ahoraMs + espera, notas: [] };
    n = conMarca(n, ahoraMs + espera, c.id);
    cambio = true;
  }
  return cambio ? { ...n, mundo: { ...n.mundo, iniciativaDeContactos: nuevas } } : nucleo;
}

/** Los contactos a los que ya les toca despertarse por su cuenta. */
export function contactosConIniciativaVencida(nucleo: Nucleo, ahoraMs: number): readonly { readonly contactoId: string; readonly notas: readonly string[] }[] {
  return Object.entries(nucleo.mundo.iniciativaDeContactos ?? {})
    .filter(([id, i]) => i.proximoMs <= ahoraMs && esContactoSimulado(nucleo, nucleo.mundo.personas[id]))
    .sort((a, b) => a[1].proximoMs - b[1].proximoMs)
    .map(([contactoId, i]) => ({ contactoId, notas: i.notas }));
}

/** El contacto eligió cuándo volver a despertarse (dentro de las cotas de costo); se borran las notas que ya leyó. */
export function reprogramarIniciativaDeContacto(nucleo: Nucleo, contactoId: string, ahoraMs: number, pideEnMs?: number): Nucleo {
  const intervalo = Math.min(MAX_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS, Math.max(MIN_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS, pideEnMs !== undefined ? pideEnMs - ahoraMs : 3 * 86_400_000));
  const proximoMs = ahoraMs + intervalo;
  const n = { ...nucleo, mundo: { ...nucleo.mundo, iniciativaDeContactos: { ...(nucleo.mundo.iniciativaDeContactos ?? {}), [contactoId]: { proximoMs, notas: [] } } } };
  return conMarca(n, proximoMs, contactoId);
}

/** Le contestaron a un contacto: lo ve en su próximo despertar, que se adelanta para cuando le llega la respuesta. */
export function avisarAlContacto(nucleo: Nucleo, contactoId: string, nota: string, enMs: number): Nucleo {
  const previa = nucleo.mundo.iniciativaDeContactos?.[contactoId];
  const notas = [...(previa?.notas ?? []), nota.slice(0, 300)].slice(-MAX_NOTAS_DE_CONTACTO);
  const proximoMs = previa ? Math.min(previa.proximoMs, enMs) : enMs;
  const n = { ...nucleo, mundo: { ...nucleo.mundo, iniciativaDeContactos: { ...(nucleo.mundo.iniciativaDeContactos ?? {}), [contactoId]: { proximoMs, notas } } } };
  return conMarca(n, proximoMs, contactoId);
}
