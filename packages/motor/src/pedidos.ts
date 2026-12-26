/**
 * Pedidos de clientes (etapa 6.1): el motor genera envíos entre dos sitios (hoy Tierra y Luna, en los dos
 * sentidos) para el dueño; él acepta uno y le asigna una nave que esté en el origen. La nave sale con su
 * trayectoria, llega a los 3 días y el cliente paga (con el impuesto automático). Todo puro. Los números
 * son propuestas.
 *
 * Cada cliente pide cuando quiere: el sentido se sortea según las rutas del cliente, sin mirar dónde están
 * las naves del dueño. Un pedido de la Luna solo se puede aceptar con una nave que esté en la Luna.
 *
 * Quién decide (principio del 16/12): ni los pedidos ni las naves se resuelven solos. Si la empresa tiene
 * gerente de operaciones, es él quien mira cada pedido nuevo y quien decide si una nave que quedó en la Luna
 * espera una carga o vuelve (ver `operaciones.ts`); el dueño sigue pudiendo aceptar pedidos él mismo.
 * Simplificación (propuesta): una nave que vuelve vacía tarda 72 horas, sin trayectoria dibujada; durante
 * esos días sigue en la Luna, ocupada, con su piloto. Sin gerente, la nave vuelve apenas termina de descargar.
 */
import { ORGANIZACION_CLIENTE_DE, PODA_DE_PEDIDOS_MS } from '@light-delay/contrato';
export { PODA_DE_PEDIDOS_MS };
import { type Manejador, type NuevoEvento, type Salida, agendar } from './agenda.js';
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { registrarMovimientos } from './dinero.js';
import { alcanzaElCombustible, calculoDeSalidaDeNave, encolarOperacionesDeActivos, quemadoDeVuelo, puntoDelSitio } from './combustibleDeNaves.js';
import { calcularSalida } from './vuelo.js';
import { type Movimiento, cobrar } from './economia.js';
import { NOMBRE_DEL_SITIO, type Sitio } from './lugares.js';
import type { Activo, DatosMundo, Nucleo, Pedido } from './nucleo.js';
import { sortearEventoDeViaje } from './eventosDeViaje.js';
import { demoraDeRevisionMs } from './gerencia.js';
import { registrarHecho } from './resultados.js';
import { rutaEntre, sitioDeActivo, UBICACION_DEL_SITIO } from './rutas.js';
import { ubicacionEnTrayectoria } from './trayectoria.js';

export const PEDIDO_NUEVO = 'pedido-nuevo';
export const PEDIDO_VENCE = 'pedido-vence';
export const LLEGADA_DE_PEDIDO = 'llegada-de-pedido';
export const REGRESO_DE_NAVE = 'regreso-de-nave';
/** Si a una nave no le alcanza el combustible para volver, lo reintenta cada tanto (cuando alguien le cargue). */
export const REINTENTO_DE_REGRESO_MS = 24 * 3_600_000;
/** El gerente de operaciones mira un pedido nuevo y decide si lo acepta, se lo consulta al dueño o lo deja. */
export const REVISION_DE_PEDIDO = 'revision-de-pedido';
/** El gerente de operaciones decide qué hace con una nave que quedó en la Luna: esperar una carga o mandarla de vuelta. */
export const DECISION_DE_NAVE = 'decision-de-nave';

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

const CARGAS_A_LA_LUNA = ['Repuestos para la planta', 'Víveres para la base', 'Equipos de perforación', 'Paneles solares', 'Material de laboratorio'];
const CARGAS_A_LA_TIERRA = ['Ilmenita refinada', 'Hielo de agua en contenedores', 'Muestras de regolito', 'Helio-3 en cilindros', 'Equipos para reparar en la Tierra'];
/** Qué se lleva, según adónde va. */
const CARGAS: Readonly<Record<Sitio, readonly string[]>> = { luna: CARGAS_A_LA_LUNA, tierra: CARGAS_A_LA_TIERRA };

/** Una ruta que un cliente pide, con su peso en el sorteo. */
interface RutaDeCliente {
  readonly origen: Sitio;
  readonly destino: Sitio;
  readonly peso: number;
}
/**
 * (propuesta) Qué rutas pide cada cliente y con qué frecuencia relativa. Selene Minerales manda más de lo
 * que recibe: 3 de cada 5 pedidos van a la Luna y 2 de cada 5 vuelven a la Tierra. Los clientes futuros
 * traen sus propias rutas.
 */
const CLIENTES: readonly { readonly empresaId: string; readonly rutas: readonly RutaDeCliente[] }[] = [
  {
    empresaId: 'e-selene',
    rutas: [
      { origen: 'tierra', destino: 'luna', peso: 3 },
      { origen: 'luna', destino: 'tierra', peso: 2 },
    ],
  },
];
const nombreDe = (mundo: DatosMundo, empresaId: string): string => mundo.empresas[empresaId]?.nombre ?? 'Un cliente';

export class PedidoInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'PedidoInvalido';
  }
}

export const pedidosDe = (mundo: DatosMundo): Readonly<Record<string, Pedido>> => mundo.pedidos ?? {};


/** Cuándo terminó un pedido, o `undefined` si sigue abierto o en curso (esos no se podan nunca). */
const finDeUnPedido = (p: Pedido): number | undefined => (p.estado === 'vencido' ? p.venceMs : p.estado === 'entregado' ? p.llegadaMs : undefined);

/** Saca los pedidos terminados hace más de `PODA_DE_PEDIDOS_MS`. Los abiertos y en curso quedan siempre. */
export function podarPedidos(pedidos: Readonly<Record<string, Pedido>>, ahoraMs: number): Readonly<Record<string, Pedido>> {
  const quedan = Object.entries(pedidos).filter(([, p]) => {
    const fin = finDeUnPedido(p);
    return fin === undefined || fin + PODA_DE_PEDIDOS_MS >= ahoraMs;
  });
  return quedan.length === Object.keys(pedidos).length ? pedidos : Object.fromEntries(quedan);
}

/** El número del próximo pedido: sigue al contador, o al mayor id que haya si el mundo es anterior al contador. */
export function numeroDelProximoPedido(mundo: DatosMundo): number {
  if (mundo.contadorPedidos !== undefined) return mundo.contadorPedidos + 1;
  const numeros = Object.keys(pedidosDe(mundo)).map((id) => Number(/^ped-(\d+)$/.exec(id)?.[1] ?? 0));
  return Math.max(0, Object.keys(pedidosDe(mundo)).length, ...numeros) + 1;
}

/** De dónde sale un pedido (los anteriores a los de vuelta no lo guardan: salían de la Tierra). */
export const origenDe = (p: Pedido): Sitio => p.origen ?? 'tierra';

/** Elige una ruta del cliente según su peso. */
function elegirRuta(azar: EstadoAzar, rutas: readonly RutaDeCliente[]): { readonly ruta: RutaDeCliente; readonly azar: EstadoAzar } {
  const total = rutas.reduce((suma, r) => suma + r.peso, 0);
  const s = enteroEntre(azar, 0, total - 1);
  let acumulado = 0;
  for (const ruta of rutas) {
    acumulado += ruta.peso;
    if (s.valor < acumulado) return { ruta, azar: s.azar };
  }
  return { ruta: rutas[rutas.length - 1]!, azar: s.azar };
}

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
    const facil: Pedido = { id: 'ped-1', empresaId, clienteId: 'e-selene', cliente: nombreDe(mundo, 'e-selene'), carga: 'Víveres para la base', kg: 250, origen: 'tierra', destino: 'luna', pago: 45_000, venceMs: evento.en + VIGENCIA_INDUCCION_MS, estado: 'abierto' };
    return {
      mundo: { ...mundo, pedidos: { ...pedidosDe(mundo), [facil.id]: facil } },
      azar: espera.azar,
      nuevos: [siguiente, { en: facil.venceMs, tipo: PEDIDO_VENCE, datos: { pedidoId: facil.id } }],
      salidas: [{ tipo: 'pedido-nuevo', datos: { empresaId, pedidoId: facil.id } }],
    };
  }
  const c = enteroEntre(espera.azar, 0, CLIENTES.length - 1);
  const cliente = CLIENTES[c.valor]!;
  const r = elegirRuta(c.azar, cliente.rutas);
  const cargas = CARGAS[r.ruta.destino];
  const k = enteroEntre(r.azar, 0, cargas.length - 1);
  const kg = enteroEntre(k.azar, 200, 800);
  // (propuesta) Pago: 30.000 más 30 por kilo, redondeado a 100.
  const pago = Math.round((30_000 + kg.valor * 30) / 100) * 100;
  const numero = numeroDelProximoPedido(mundo);
  const id = `ped-${numero}`;
  const pedido: Pedido = {
    id,
    empresaId,
    clienteId: cliente.empresaId,
    cliente: nombreDe(mundo, cliente.empresaId),
    carga: cargas[k.valor]!,
    kg: kg.valor,
    origen: r.ruta.origen,
    destino: r.ruta.destino,
    pago,
    venceMs: evento.en + VIGENCIA_DEL_PEDIDO_MS,
    estado: 'abierto',
  };
  // Quién lo mira lo deciden los miembros, no el motor: el pedido entra a la bandeja de eventos y le llega a quien le importa
  // por su puesto. La revisión es un recordatorio que vuelve a ponerlo en la bandeja mientras siga abierto.
  const demora = demoraDeRevisionMs(kg.azar);
  const revision: NuevoEvento[] = [{ en: evento.en + demora.valor, tipo: REVISION_DE_PEDIDO, datos: { pedidoId: id } }];
  return {
    mundo: { ...mundo, contadorPedidos: numero, pedidos: { ...podarPedidos(pedidosDe(mundo), evento.en), [id]: pedido } }, // de paso se podan los pedidos viejos
    azar: demora.azar,
    nuevos: [siguiente, { en: pedido.venceMs, tipo: PEDIDO_VENCE, datos: { pedidoId: id } }, ...revision],
    salidas: [{ tipo: 'pedido-nuevo', datos: { empresaId, pedidoId: id } }],
  };
};

/**
 * Qué falta hoy para cumplir un pedido, dicho como recursos y no como puestos ("alguien que pueda pilotear una nave", no "un Piloto"):
 * qué puesto cubre esa falta lo deduce quien lee esto, según la empresa. Vacío si el pedido se puede cumplir. (Propuesta: el motor
 * todavía busca al que pilotea por el puesto "Piloto", a sacar cuando los puestos salgan de la plantilla del rubro.)
 */
export function queFaltaParaCumplir(mundo: DatosMundo, p: Pedido): readonly string[] {
  const origen = origenDe(p);
  const naves = Object.values(mundo.activos).filter((a) => a.empresaId === p.empresaId && sitioDeActivo(a) === origen);
  const conCombustible = naves.filter((a) => alcanzaElCombustible(a, p, origen, p.venceMs));
  if (naves.length > 0 && conCombustible.length === 0) return ['combustible en el tanque de la nave para ese vuelo (hay que cargarlo en una estación)'];
  if (origen === 'luna') return naves.some((a) => a.pilotoId !== undefined) ? [] : ['una nave de la empresa esperando en la Luna con su piloto a bordo'];
  const ocupados = new Set(Object.values(mundo.activos).flatMap((a) => (a.pilotoId ? [a.pilotoId] : [])));
  const hayPiloto = Object.values(mundo.personas).some((x) => x.empresaId === p.empresaId && x.puesto === 'Piloto' && !ocupados.has(x.id));
  return [...(naves.some((a) => a.pilotoId === undefined) ? [] : ['una nave libre en la Tierra']), ...(hayPiloto ? [] : ['alguien libre que pueda pilotear una nave'])];
}

/** Lo que falta para cumplir ese pedido (ver `queFaltaParaCumplir`); vacío si se puede o si el pedido no existe. */
export const queFaltaParaElPedido = (mundo: DatosMundo, pedidoId: string): readonly string[] => {
  const p = pedidosDe(mundo)[pedidoId];
  return p ? queFaltaParaCumplir(mundo, p) : [];
};

export const manejadorPedidoVence: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const p = pedidosDe(mundo)[pedidoId];
  if (!p || p.estado !== 'abierto') return { mundo, azar };
  const faltaba = queFaltaParaCumplir(mundo, p); // lo que faltaba justo cuando venció: queda en el registro para quien lo mire
  const vencido: DatosMundo = { ...mundo, pedidos: { ...pedidosDe(mundo), [pedidoId]: { ...p, estado: 'vencido' } } };
  const salidas: Salida[] =
    mundo.fase === 'induccion'
      ? []
      : [{ tipo: 'pedido-vencido', datos: { empresaId: p.empresaId, pedidoId, estado: 'vencido', texto: `Venció sin cumplirse el pedido de ${p.cliente} (${p.carga}, ${p.pago} créditos)${faltaba.length ? `: faltaba ${faltaba.join(' y ')}` : ': había con qué cumplirlo y nadie lo tomó'}.` } }];
  // Cada hecho es de quien decidió: si el gerente consultó al dueño y no hubo respuesta, la duda es suya (dudoso, no mueve la
  // confianza). Si nadie decidió nada (por ejemplo, no había nave libre), el pedido venció sin hecho de nadie.
  const quien = p.consultadoA && mundo.fase !== 'induccion' ? p.consultadoA : undefined;
  return { mundo: quien ? registrarHecho(vencido, quien, { enMs: evento.en, clase: 'dudoso', area: 'pedidos', sujeto: p.clienteId }) : vencido, azar, salidas };
};

/**
 * Acepta un pedido: la nave sale ya con la trayectoria de la ruta y se agenda la llegada.
 * La nave tiene que estar en el origen del pedido. Si sale de la Luna, el piloto es el que ya viene a bordo
 * (`pilotoId` se puede omitir), la nave no sale hasta terminar de descargar y se cancela su regreso vacío.
 */
export function aceptarPedido(
  nucleo: Nucleo,
  empresaId: string,
  pedidoId: string,
  activoId: string,
  pilotoId: string | undefined,
  ahoraMs: number,
  tambien: readonly string[] = [],
): { readonly nucleo: Nucleo; readonly llegadaMs: number } {
  const r = iniciarViaje(nucleo.mundo, nucleo.azar, empresaId, pedidoId, activoId, pilotoId, ahoraMs, tambien);
  // La nave ya no vuelve vacía: se cancela lo que tenía agendado (el regreso o la decisión de qué hacer con ella).
  const agenda = nucleo.agenda.filter((e) => !((e.tipo === REGRESO_DE_NAVE || e.tipo === DECISION_DE_NAVE) && (e.datos as { activoId?: string } | undefined)?.activoId === activoId));
  return { nucleo: agendar({ ...nucleo, agenda, mundo: r.mundo, azar: r.azar }, r.nuevos), llegadaMs: r.llegadaMs };
}

export interface InicioDeViaje {
  readonly mundo: DatosMundo;
  readonly azar: EstadoAzar;
  readonly nuevos: readonly NuevoEvento[];
  readonly llegadaMs: number;
}

/**
 * La parte pura de aceptar un pedido (la usan el dueño, con `aceptarPedido`, y los miembros del equipo que
 * deciden por su cuenta, desde un evento): valida, pone a la nave en viaje y devuelve lo que hay que agendar.
 */
export function iniciarViaje(
  mundoActual: DatosMundo,
  azarActual: EstadoAzar,
  empresaId: string,
  pedidoId: string,
  activoId: string,
  pilotoId: string | undefined,
  ahoraMs: number,
  tambien: readonly string[] = [],
): InicioDeViaje {
  const nucleo = { mundo: mundoActual };
  const empresa = nucleo.mundo.empresas[empresaId];
  const pedido = pedidosDe(nucleo.mundo)[pedidoId];
  if (!empresa || empresa.duenoUid === null) throw new PedidoInvalido('Esa empresa no puede aceptar pedidos.');
  if (!pedido || pedido.empresaId !== empresaId) throw new PedidoInvalido('Ese pedido no existe.');
  if (pedido.estado !== 'abierto' || pedido.venceMs <= ahoraMs) throw new PedidoInvalido('Ese pedido ya no está disponible.');
  const origen = origenDe(pedido);
  const ruta = rutaEntre(origen, pedido.destino);
  if (!ruta) throw new PedidoInvalido(`Todavía no hay viajes de ${NOMBRE_DEL_SITIO[origen]} a ${NOMBRE_DEL_SITIO[pedido.destino]}.`);
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId) throw new PedidoInvalido('Esa nave no es tuya.');
  if (sitioDeActivo(nave) !== origen) throw new PedidoInvalido(`Esa nave no está disponible: no está en ${NOMBRE_DEL_SITIO[origen]}.`);
  // Una nave que ya tiene piloto a bordo (la que espera en la Luna) sigue con él.
  const aBordo = nave.pilotoId;
  if (aBordo && pilotoId && pilotoId !== aBordo) throw new PedidoInvalido('Esa nave ya tiene su piloto a bordo.');
  const pilotoElegido = aBordo ?? pilotoId;
  if (!pilotoElegido) throw new PedidoInvalido('Elegí un piloto.');
  const piloto = nucleo.mundo.personas[pilotoElegido];
  if (!piloto || piloto.empresaId !== empresaId || piloto.puesto !== 'Piloto') throw new PedidoInvalido('Esa persona no es un piloto de tu empresa.');
  if (!aBordo && Object.values(nucleo.mundo.activos).some((a) => a.pilotoId === pilotoElegido)) throw new PedidoInvalido('Ese piloto ya está en un viaje.');

  // Desde la Luna, la nave sale cuando termina de descargar el pedido anterior.
  const libreMs = Object.values(pedidosDe(nucleo.mundo)).reduce((m, p) => (p.activoId === activoId && p.estado === 'entregado' && p.llegadaMs !== undefined ? Math.max(m, p.llegadaMs + DESCARGA_MS) : m), 0);
  const salidaMs = origen === 'luna' ? Math.max(ahoraMs, libreMs) : ahoraMs;
  // Una nave puede llevar varios pedidos de varios clientes en un mismo vuelo: mismo origen, mismo destino y que entren en la bodega.
  const extras = [...new Set(tambien)].filter((id) => id !== pedidoId).map((id) => {
    const q = pedidosDe(nucleo.mundo)[id];
    if (!q || q.empresaId !== empresaId) throw new PedidoInvalido(`El pedido ${id} no existe.`);
    if (q.estado !== 'abierto' || q.venceMs <= ahoraMs) throw new PedidoInvalido(`El pedido ${id} ya no está disponible.`);
    if (origenDe(q) !== origen || q.destino !== pedido.destino) throw new PedidoInvalido(`El pedido ${id} no va de ${NOMBRE_DEL_SITIO[origen]} a ${NOMBRE_DEL_SITIO[pedido.destino]}: no se puede juntar en el mismo vuelo.`);
    return q;
  });
  const cargaTotal = pedido.kg + extras.reduce((s, q) => s + q.kg, 0);
  const calculo = calculoDeSalidaDeNave(nave, origen, pedido.destino, cargaTotal, salidaMs);
  if (calculo && !calculo.factible) throw new PedidoInvalido(`Esa nave no puede hacer el vuelo: ${calculo.motivo}`);
  const trayectoria = ruta.planificar(salidaMs);
  const viajando: Activo = {
    ...nave,
    estado: 'en-viaje',
    ubicacion: ubicacionEnTrayectoria(trayectoria, ahoraMs),
    trayectoria,
    pilotoId: pilotoElegido,
  };
  const aceptado: Pedido = { ...pedido, estado: 'en-curso', activoId, pilotoId: pilotoElegido, salidaMs, llegadaMs: trayectoria.llegadaMs };
  const juntos: Record<string, Pedido> = Object.fromEntries(extras.map((q) => [q.id, { ...q, estado: 'en-curso' as const, activoId, pilotoId: pilotoElegido, salidaMs, llegadaMs: trayectoria.llegadaMs }]));
  const { fase: _fase, ...mundoSinFase } = nucleo.mundo; // sale el primer envío: se acaba la primera sesión
  void _fase;
  const quemado = calculo ? quemadoDeVuelo(nave, `viaje:${pedidoId}`, calculo.combustibleNecesarioKg, ahoraMs) : undefined;
  const mundo: DatosMundo = encolarOperacionesDeActivos({ ...mundoSinFase, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: aceptado, ...juntos }, activos: { ...nucleo.mundo.activos, [activoId]: viajando } }, quemado ? [quemado] : []);
  const ev = sortearEventoDeViaje(azarActual, pedidoId, trayectoria.salidaMs, trayectoria.llegadaMs);
  return { mundo, azar: ev.azar, nuevos: [{ en: trayectoria.llegadaMs, tipo: LLEGADA_DE_PEDIDO, datos: { pedidoId } }, ...extras.map((q) => ({ en: trayectoria.llegadaMs, tipo: LLEGADA_DE_PEDIDO, datos: { pedidoId: q.id } })), ev.evento], llegadaMs: trayectoria.llegadaMs };
}

/**
 * La nave llega a su destino: se entrega y el cliente paga (con impuesto automático). En la Luna queda esperando
 * (y se agenda su regreso vacío por si no toma un pedido de vuelta); en la Tierra queda libre, con su piloto.
 */
export const manejadorLlegadaDePedido: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const p = pedidosDe(mundo)[pedidoId];
  const nave = p?.activoId ? mundo.activos[p.activoId] : undefined;
  const empresa = p ? mundo.empresas[p.empresaId] : undefined;
  if (!p || p.estado !== 'en-curso' || !nave || !empresa) return { mundo, azar };
  const cobro = cobrar(empresa.finanzas, p.pago, ORGANIZACION_CLIENTE_DE[p.clienteId]);
  const salidas: Salida[] = [
    { tipo: 'movimientos', datos: { empresaId: p.empresaId, enMs: evento.en, movimientos: cobro.movimientos as readonly Movimiento[] } },
    { tipo: 'pedido-entregado', datos: { empresaId: p.empresaId, pedidoId } },
  ];
  const { pilotoId: _libre, ...sinPiloto } = nave;
  void _libre;
  const llegada: Activo =
    p.destino === 'luna'
      ? { ...nave, estado: 'en-luna', ubicacion: UBICACION_DEL_SITIO.luna, trayectoria: null }
      : { ...sinPiloto, estado: 'en-tierra', ubicacion: UBICACION_DEL_SITIO.tierra, trayectoria: null };
  const entregado: DatosMundo = {
    ...mundo,
    pedidos: { ...pedidosDe(mundo), [pedidoId]: { ...p, estado: 'entregado' } },
    activos: { ...mundo.activos, [nave.id]: llegada },
    empresas: { ...mundo.empresas, [p.empresaId]: { ...empresa, finanzas: cobro.finanzas } },
  };
  // Si la nave llevaba varios pedidos, la decisión de qué hace después se agenda una sola vez (con el primero que llega).
  const yaEntregadoEnElMismoVuelo = Object.values(pedidosDe(mundo)).some((q) => q.id !== pedidoId && q.activoId === p.activoId && q.estado === 'entregado' && q.llegadaMs === p.llegadaMs);
  const conPlata = registrarMovimientos(entregado, { empresaId: p.empresaId, idBase: `cobro:${pedidoId}`, enMs: evento.en }, cobro.movimientos);
  // Si lo aceptó un miembro y llegó y se cobró, es un acierto claro suyo. (No mide la ganancia: el motor todavía no calcula el costo de cada pedido.)
  return {
    mundo: p.decididoPor ? registrarHecho(conPlata, p.decididoPor, { enMs: evento.en, clase: 'acierto', area: 'pedidos', sujeto: p.clienteId }) : conPlata,
    azar,
    nuevos: p.destino === 'luna' && !yaEntregadoEnElMismoVuelo ? [{ en: evento.en + DESCARGA_MS, tipo: DECISION_DE_NAVE, datos: { activoId: nave.id, desdeMs: evento.en + DESCARGA_MS } }] : [],
    salidas,
  };
};

/** La nave vuelve vacía a la Tierra (el gerente lo decidió): queda libre y su piloto también. Solo si sigue esperando en la Luna. */
export const manejadorRegresoDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId } = evento.datos as { activoId: string };
  const { decididoEn } = evento.datos as { activoId: string; decididoEn?: number };
  const nave = mundo.activos[activoId];
  if (!nave || nave.estado !== 'en-luna') return { mundo, azar };
  // Si después de decidir el regreso la nave entregó otra carga en la Luna, esa decisión quedó vieja.
  if (decididoEn !== undefined && Object.values(pedidosDe(mundo)).some((p) => p.activoId === activoId && p.estado === 'entregado' && (p.llegadaMs ?? 0) > decididoEn)) return { mundo, azar };
  // Volver vacía también cuesta combustible: si no le alcanza, se queda en la Luna hasta cargar y lo vuelve a intentar.
  const calculo = nave.fisica ? calcularSalida({ fisica: nave.fisica, origen: puntoDelSitio('luna'), destino: puntoDelSitio('tierra'), salidaMs: evento.en, cargaKg: 0 }) : undefined;
  if (calculo && !calculo.factible) {
    return { mundo, azar, nuevos: [{ en: evento.en + REINTENTO_DE_REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: evento.datos }], salidas: [{ tipo: 'nave-sin-combustible', datos: { empresaId: nave.empresaId, activoId, texto: `La nave ${nave.matricula} no puede volver a la Tierra: ${calculo.motivo}` } }] };
  }
  const { pilotoId: _libre, ...libre } = nave;
  void _libre;
  const enTierra: Activo = { ...libre, estado: 'en-tierra', ubicacion: UBICACION_DEL_SITIO.tierra, trayectoria: null };
  const quemado = calculo ? quemadoDeVuelo(nave, `regreso:${activoId}:${evento.en}`, calculo.combustibleNecesarioKg, evento.en) : undefined;
  return { mundo: encolarOperacionesDeActivos({ ...mundo, activos: { ...mundo.activos, [activoId]: enTierra } }, quemado ? [quemado] : []), azar, salidas: [{ tipo: 'nave-de-regreso', datos: { empresaId: nave.empresaId, activoId } }] };
};

