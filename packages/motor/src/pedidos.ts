/**
 * Pedidos de clientes (etapa 6.1): el motor genera envíos a la Luna para el dueño; él acepta uno y le
 * asigna una nave y un piloto. La nave sale con su trayectoria, llega a los 3 días, el cliente paga
 * (con el impuesto automático) y la nave vuelve a la Tierra. Todo puro. Los números son propuestas.
 *
 * Simplificación (propuesta): el regreso no tiene trayectoria dibujada; durante esos días la nave
 * figura en viaje y sigue ocupada, y el piloto con ella.
 */
import { type Manejador, type NuevoEvento, type Salida, agendar } from './agenda.js';
import { type EstadoAzar, enteroEntre } from './azar.js';
import { type Movimiento, cobrar } from './economia.js';
import { BASE_SELENE, PUERTO_ESPACIAL } from './lugares.js';
import type { Activo, DatosMundo, Nucleo, Pedido } from './nucleo.js';
import { sortearEventoDeViaje } from './eventosDeViaje.js';
import { planificarViajeALaLuna, ubicacionEnTrayectoria } from './trayectoria.js';

export const PEDIDO_NUEVO = 'pedido-nuevo';
export const PEDIDO_VENCE = 'pedido-vence';
export const LLEGADA_DE_PEDIDO = 'llegada-de-pedido';
export const REGRESO_DE_NAVE = 'regreso-de-nave';

const MIN = 60_000;
const HORA = 60 * MIN;
/** (propuesta) El primer pedido llega entre 20 y 60 minutos; después, uno cada 6 a 18 horas. Hasta 3 abiertos a la vez. */
const PRIMER_PEDIDO_MS = [20 * MIN, 60 * MIN] as const;
const ENTRE_PEDIDOS_MS = [6 * HORA, 18 * HORA] as const;
export const MAXIMO_DE_PEDIDOS_ABIERTOS = 3;
/** (propuesta) La oferta vale 48 horas. */
export const VIGENCIA_DEL_PEDIDO_MS = 48 * HORA;
/** (propuesta) El primer envío de la primera sesión vale una semana. */
const VIGENCIA_INDUCCION_MS = 7 * 24 * HORA;
/** (propuesta) Descarga en la Luna y vuelta: 12 horas más los 3 días de regreso. */
export const DESCARGA_MS = 12 * HORA;
export const REGRESO_MS = 72 * HORA;

const CARGAS = ['Repuestos para la planta', 'Víveres para la base', 'Equipos de perforación', 'Paneles solares', 'Material de laboratorio'];
const CLIENTES = [{ empresaId: 'e-selene' }] as const;
const nombreDe = (mundo: DatosMundo, empresaId: string): string => mundo.empresas[empresaId]?.nombre ?? 'Un cliente';

export class PedidoInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'PedidoInvalido';
  }
}

export const pedidosDe = (mundo: DatosMundo): Readonly<Record<string, Pedido>> => mundo.pedidos ?? {};

/** Evento que genera el próximo pedido de una empresa del jugador. */
export const eventoPedidoNuevo = (en: number, empresaId: string): NuevoEvento => ({ en, tipo: PEDIDO_NUEVO, datos: { empresaId } });

/** Hora del primer pedido de una empresa que todavía no tiene la cadena en marcha. */
export function primerPedido(azar: EstadoAzar, ahoraMs: number, empresaId: string, induccion = false): { readonly evento: NuevoEvento; readonly azar: EstadoAzar } {
  if (induccion) return { evento: eventoPedidoNuevo(ahoraMs + MIN, empresaId), azar };
  const s = enteroEntre(azar, PRIMER_PEDIDO_MS[0], PRIMER_PEDIDO_MS[1]);
  return { evento: eventoPedidoNuevo(ahoraMs + s.valor, empresaId), azar: s.azar };
}

export const manejadorPedidoNuevo: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { empresaId } = evento.datos as { empresaId: string };
  if (!mundo.empresas[empresaId]) return { mundo, azar }; // la empresa ya no existe: se descarta
  const espera = enteroEntre(azar, ENTRE_PEDIDOS_MS[0], ENTRE_PEDIDOS_MS[1]);
  const siguiente = eventoPedidoNuevo(evento.en + espera.valor, empresaId);
  const abiertos = Object.values(pedidosDe(mundo)).filter((p) => p.empresaId === empresaId && p.estado === 'abierto').length;
  if (abiertos >= MAXIMO_DE_PEDIDOS_ABIERTOS) return { mundo, azar: espera.azar, nuevos: [siguiente] };
  if (mundo.fase === 'induccion' && Object.keys(pedidosDe(mundo)).length === 0) {
    // (propuesta) Primer envío fácil: poca carga, buen pago y una semana para decidir.
    const facil: Pedido = { id: 'ped-1', empresaId, clienteId: 'e-selene', cliente: nombreDe(mundo, 'e-selene'), carga: 'Víveres para la base', kg: 250, destino: 'luna', pago: 45_000, venceMs: evento.en + VIGENCIA_INDUCCION_MS, estado: 'abierto' };
    return {
      mundo: { ...mundo, pedidos: { ...pedidosDe(mundo), [facil.id]: facil } },
      azar: espera.azar,
      nuevos: [siguiente, { en: facil.venceMs, tipo: PEDIDO_VENCE, datos: { pedidoId: facil.id } }],
      salidas: [{ tipo: 'pedido-nuevo', datos: { empresaId, pedidoId: facil.id } }],
    };
  }
  const c = enteroEntre(espera.azar, 0, CLIENTES.length - 1);
  const k = enteroEntre(c.azar, 0, CARGAS.length - 1);
  const kg = enteroEntre(k.azar, 200, 800);
  const cliente = CLIENTES[c.valor]!;
  // (propuesta) Pago: 30.000 más 30 por kilo, redondeado a 100.
  const pago = Math.round((30_000 + kg.valor * 30) / 100) * 100;
  const id = `ped-${Object.keys(pedidosDe(mundo)).length + 1}`;
  const pedido: Pedido = {
    id,
    empresaId,
    clienteId: cliente.empresaId,
    cliente: nombreDe(mundo, cliente.empresaId),
    carga: CARGAS[k.valor]!,
    kg: kg.valor,
    destino: 'luna',
    pago,
    venceMs: evento.en + VIGENCIA_DEL_PEDIDO_MS,
    estado: 'abierto',
  };
  return {
    mundo: { ...mundo, pedidos: { ...pedidosDe(mundo), [id]: pedido } },
    azar: kg.azar,
    nuevos: [siguiente, { en: pedido.venceMs, tipo: PEDIDO_VENCE, datos: { pedidoId: id } }],
    salidas: [{ tipo: 'pedido-nuevo', datos: { empresaId, pedidoId: id } }],
  };
};

export const manejadorPedidoVence: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const p = pedidosDe(mundo)[pedidoId];
  if (!p || p.estado !== 'abierto') return { mundo, azar };
  return { mundo: { ...mundo, pedidos: { ...pedidosDe(mundo), [pedidoId]: { ...p, estado: 'vencido' } } }, azar };
};

/** Acepta un pedido: la nave sale ya, con la trayectoria a la Luna, y se agenda la llegada. */
export function aceptarPedido(
  nucleo: Nucleo,
  empresaId: string,
  pedidoId: string,
  activoId: string,
  pilotoId: string,
  ahoraMs: number,
): { readonly nucleo: Nucleo; readonly llegadaMs: number } {
  const empresa = nucleo.mundo.empresas[empresaId];
  const pedido = pedidosDe(nucleo.mundo)[pedidoId];
  if (!empresa || empresa.duenoUid === null) throw new PedidoInvalido('Esa empresa no puede aceptar pedidos.');
  if (!pedido || pedido.empresaId !== empresaId) throw new PedidoInvalido('Ese pedido no existe.');
  if (pedido.estado !== 'abierto' || pedido.venceMs <= ahoraMs) throw new PedidoInvalido('Ese pedido ya no está disponible.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId) throw new PedidoInvalido('Esa nave no es tuya.');
  if (nave.estado !== 'en-tierra') throw new PedidoInvalido('Esa nave no está disponible: no está en la Tierra.');
  const piloto = nucleo.mundo.personas[pilotoId];
  if (!piloto || piloto.empresaId !== empresaId || piloto.puesto !== 'Piloto') throw new PedidoInvalido('Esa persona no es un piloto de tu empresa.');
  if (Object.values(nucleo.mundo.activos).some((a) => a.pilotoId === pilotoId)) throw new PedidoInvalido('Ese piloto ya está en un viaje.');

  const trayectoria = planificarViajeALaLuna({ salidaMs: ahoraMs });
  const viajando: Activo = {
    ...nave,
    estado: 'en-viaje',
    ubicacion: ubicacionEnTrayectoria(trayectoria, ahoraMs),
    trayectoria,
    pilotoId,
  };
  const aceptado: Pedido = { ...pedido, estado: 'en-curso', activoId, pilotoId, salidaMs: ahoraMs, llegadaMs: trayectoria.llegadaMs };
  const { fase: _fase, ...mundoSinFase } = nucleo.mundo; // sale el primer envío: se acaba la primera sesión
  void _fase;
  const conPedido: Nucleo = {
    ...nucleo,
    mundo: { ...mundoSinFase, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: aceptado }, activos: { ...nucleo.mundo.activos, [activoId]: viajando } },
  };
  const ev = sortearEventoDeViaje(conPedido.azar, pedidoId, trayectoria.salidaMs, trayectoria.llegadaMs);
  return {
    nucleo: agendar({ ...conPedido, azar: ev.azar }, [{ en: trayectoria.llegadaMs, tipo: LLEGADA_DE_PEDIDO, datos: { pedidoId } }, ev.evento]),
    llegadaMs: trayectoria.llegadaMs,
  };
}

/** La nave llega a la Luna: se entrega, el cliente paga (con impuesto automático) y se agenda el regreso. */
export const manejadorLlegadaDePedido: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const p = pedidosDe(mundo)[pedidoId];
  const nave = p?.activoId ? mundo.activos[p.activoId] : undefined;
  const empresa = p ? mundo.empresas[p.empresaId] : undefined;
  if (!p || p.estado !== 'en-curso' || !nave || !empresa) return { mundo, azar };
  const cobro = cobrar(empresa.finanzas, p.pago);
  const enLaLuna: Activo = { ...nave, estado: 'en-luna', ubicacion: BASE_SELENE, trayectoria: null };
  const salidas: Salida[] = [
    { tipo: 'movimientos', datos: { empresaId: p.empresaId, enMs: evento.en, movimientos: cobro.movimientos as readonly Movimiento[] } },
    { tipo: 'pedido-entregado', datos: { empresaId: p.empresaId, pedidoId } },
  ];
  return {
    mundo: {
      ...mundo,
      pedidos: { ...pedidosDe(mundo), [pedidoId]: { ...p, estado: 'entregado' } },
      activos: { ...mundo.activos, [nave.id]: enLaLuna },
      empresas: { ...mundo.empresas, [p.empresaId]: { ...empresa, finanzas: cobro.finanzas } },
    },
    azar,
    nuevos: [{ en: evento.en + DESCARGA_MS + REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: { activoId: nave.id } }],
    salidas,
  };
};

/** La nave vuelve a la Tierra: queda libre y su piloto también. */
export const manejadorRegresoDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId } = evento.datos as { activoId: string };
  const nave = mundo.activos[activoId];
  if (!nave) return { mundo, azar };
  const { pilotoId: _libre, ...libre } = nave;
  void _libre;
  const enTierra: Activo = { ...libre, estado: 'en-tierra', ubicacion: PUERTO_ESPACIAL, trayectoria: null };
  return { mundo: { ...mundo, activos: { ...mundo.activos, [activoId]: enTierra } }, azar, salidas: [{ tipo: 'nave-de-regreso', datos: { activoId } }] };
};

