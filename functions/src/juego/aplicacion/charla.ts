/**
 * La charla del jugador con un miembro del equipo, a través del proveedor de personas (etapa 4e). El juego solo arma
 * lo que le toca: los hechos del mundo, la conversación reciente, qué funciones del juego puede proponer la persona
 * (el gasto) y qué claves tienen los criterios y costumbres que el dueño le deja dichos. Quién es la persona, cómo se
 * lleva con el dueño y qué recuerda lo sabe el proveedor; el motor valida lo que la persona propone.
 */
import type { EntradaDeDespertar, Funcion } from '@light-delay/contrato';
import { AUTORIDAD_DE_GASTO, EMPRESA_DEL_JUGADOR, calendarioVisible, candidatosDe, navesEsperandoDecision, type MensajeDelEquipo, type Nucleo } from '@light-delay/motor';
import { hechosDelMundo } from './contextoIA.js';
import { legible } from './eventos.js';
import { accionesParaEntidades, type AccionesOfrecidas } from './accionesDelMundo.js';

import { FUNCION_GASTAR } from './datosParaDecidir.js';
import { MARCO_DEL_ROL } from './marcoDelRol.js';

export { FUNCION_GASTAR };

/** Las claves que el juego entiende de lo que el dueño le pide a un miembro (el motor las lee con `criteriosDe`/`costumbresDe`). */
export const MEMORIA_PERMITIDA = { criterio: ['autonomia', 'pagoMaximoSinConsultar', 'habilita'], costumbre: ['parteCadaHoras', 'largoDelParte', 'tiempoDeRespuestaS'] } as const;

export const INSTRUCCIONES_DE_CHARLA = [
  MARCO_DEL_ROL,
  'Contestás un mensaje de tu jefe o jefa en un juego de gestión de una empresa espacial de ciencia ficción dura. No sabés su nombre: tratalo de vos, sin inventarle uno. Respondé en 1 a 3 frases en "mensaje" (para: el id de tu jefe o jefa).',
  'Solo nombrá naves, cargas, clientes o cifras de HECHOS DEL MUNDO; no inventes nada.',
  'Si con tu mensaje hacés algo en la empresa (pedir plata, alquilar, contratar, cargar combustible…), tu mensaje es solo un acuse corto, con tus palabras y en el idioma en que te habla (no repitas siempre la misma fórmula): no digas si salió ni cómo. Eso te lo contamos enseguida y recién ahí lo contás.',
  'Por mensaje solo podés mandar UNA "accion". Si te piden varias, mandá la primera y decí que seguís con el resto después; no prometas en el acuse nada que no sea esa acción.',
  'Respondé a lo que te dice; tu forma de ser y tu trato con él o ella marcan el tono, sin nombrarlos.',
  'Si te da una instrucción sobre cómo trabajar (solo si te la dijo en este mensaje; nunca inventes una), guardala:',
  '- "guardarCriterio": estructura con "autonomia" ("decide-solo" si te pide que resuelvas sin consultarle, "consulta-siempre" si te pide que le consultes todo) y/o "pagoMaximoSinConsultar" (un número: hasta cuánto pagan los pedidos que podés aceptar sin consultarle) y/o "habilita" (el nombre de una función que no es de tu puesto y tu jefe o jefa te autoriza a usar desde ahora); en "texto", lo que pidió con tus palabras.',
  '- "guardarCostumbre": estructura con "tiempoDeRespuestaS" (segundos que tardás en contestar, 5 a 3600), "parteCadaHoras" (cada cuántas horas mandás tu parte; 0 si no quiere partes), y/o "largoDelParte" ("breve", "completo" o "normal" para volver al de siempre).',
  '- Para que te avisen de algo, "anotarInteres"; para dejar de ocuparte de algo, "bajarInteres" con su id.',
  '- "guardarRecuerdo" para otra cosa que valga la pena recordar.',
  'Si te parece una mala idea o no va con tu forma de ser, decíselo con respeto y no guardes nada. Si la guardás, confirmá en una frase qué harás distinto.',
  'Podés proponer "ajustarRelacion" si te hizo sentir distinto (puede rechazarse; no prometas nada).',
].join('\n');

export function catalogoDeCharla(puesto: string): Funcion[] {
  const limite = AUTORIDAD_DE_GASTO[puesto];
  return [
    {
      nombre: FUNCION_GASTAR,
      descripcion: 'Pedir plata de la caja de la empresa para algo que el jefe o la jefa te pidió.',
      estado: limite === undefined ? 'no-disponible' : 'disponible',
      ...(limite === undefined ? { motivoNoDisponible: `${puesto} no tiene autoridad para mover plata.` } : {}),
      parametros: { monto: 'numero', concepto: 'texto' },
    },
  ];
}

/** Cuántas cosas de cada tipo se le cuentan a la vez: lo demás se ve después (el motor tiene sus propios topes). */
const MAX_COSAS_EN_LA_SITUACION = 5;

/**
 * Lo que hay hoy para resolver en la empresa (pedidos abiertos, candidatos esperando, naves en la Luna sin decisión) y lo que
 * se puede hacer con eso: el mismo catálogo y las mismas validaciones que cuando algo le llega por su bandeja. Se deduce del
 * estado del mundo: no hay tabla de quién atiende qué. Quien actúa y si actúa lo decide cada miembro como persona.
 */
export function situacionDeLaEmpresa(nucleo: Nucleo, empresaId: string, ahoraMs: number, entrevistas: Readonly<Record<string, string>> = {}, propias: readonly Funcion[] = [], personaId?: string): AccionesOfrecidas {
  const pedidos = Object.values(nucleo.mundo.pedidos ?? {})
    .filter((p) => p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, MAX_COSAS_EN_LA_SITUACION)
    .map((p) => ({ tipo: 'pedido', id: p.id }));
  const candidatos = candidatosDe(nucleo.mundo, empresaId).slice(0, MAX_COSAS_EN_LA_SITUACION).map((c) => ({ tipo: 'persona', id: c.id }));
  const naves = navesEsperandoDecision(nucleo, empresaId).slice(0, MAX_COSAS_EN_LA_SITUACION).map((n) => ({ tipo: 'activo', id: n.activoId }));
  // En la charla, conseguir a alguien nuevo siempre se puede pedir (no hace falta que haya un pedido trabado).
  const a = accionesParaEntidades(nucleo, empresaId, [...pedidos, ...candidatos, ...naves], ahoraMs, { enCharla: true, entrevistas, propias, ...(personaId ? { personaId } : {}) });
  return { ...a, texto: `${a.texto || 'Hoy no hay pedidos, candidatos ni naves esperando una decisión.'} Si la empresa necesita sumar a alguien, se puede publicar un aviso con "accion" (el puesto lo elegís vos).` };
}

const CABECERA_SIN_LEER = 'LO QUE TODAVÍA NO HABÍAS LEÍDO DEL CANAL (con la hora en que se escribió cada mensaje; usalo para tener contexto):';

/** La hora de un instante, como la ven en la Tierra (hora de Buenos Aires), para que cada mensaje diga cuándo fue. */
export function horaDeMensaje(ms: number): string {
  const f = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  return f.format(new Date(ms)).replace(',', '');
}

/** Con qué contexto de tiempo y de canal se despierta a la persona. */
export interface ContextoDeCharla {
  /** Cuándo escribió el jefe el mensaje y cuándo le llegó a esta persona (ms). */
  readonly escritoMs?: number;
  readonly recibidoMs?: number;
  /** Solo en el canal de la empresa: lo que le llegó y todavía no leyó. */
  readonly canalDeEmpresa?: { readonly noLeidos: readonly MensajeDelEquipo[] };
  /** Si el mensaje no es del jefe sino de un compañero que lo nombró: cómo se llama. */
  readonly deCompanero?: string;
}

/** Lo que se le cuenta a la persona además de lo que ella ya sabe de sí misma: los hechos del mundo y la charla de hasta ahora. */
export function novedadesDeCharla(nucleo: Nucleo, personaId: string, mensajeDelJugador: string, recientes: readonly { readonly de: 'jugador' | 'persona'; readonly texto: string; readonly txMs?: number }[], contexto: ContextoDeCharla = {}, situacion?: AccionesOfrecidas): EntradaDeDespertar['novedades'] {
  const p = nucleo.mundo.personas[personaId];
  const empresa = p?.empresaId ? nucleo.mundo.empresas[p.empresaId] : undefined;
  const cuando = (ms: number | undefined): string => (ms === undefined ? '' : `[${horaDeMensaje(ms)}] `);
  const conversacion = contexto.canalDeEmpresa
    ? []
    : recientes.slice(-8).map((m) => `${cuando(m.txMs)}${m.de === 'jugador' ? 'Jefe' : (p?.nombre ?? 'Vos')}: ${m.texto}`);
  const sinLeer = (contexto.canalDeEmpresa?.noLeidos ?? []).map((m) => `${cuando(m.txMs)}${m.deId === 'jugador' ? 'Jefe' : m.deNombre}: ${m.texto}`);
  return [
    { origen: 'sistema', texto: `EMPRESA: ${empresa ? `${empresa.nombre} (${empresa.rubro})` : 'independiente'}.` },
    ...(empresa && p?.empresaId ? [{ origen: 'sistema' as const, texto: agendaParaElMiembro(nucleo, p.empresaId, nucleo.avanzadoHasta).slice(0, 1100) }] : []),
    { origen: 'sistema', texto: `HECHOS DEL MUNDO: ${hechosDelMundo(nucleo)}`.slice(0, 1800) },
    ...(situacion?.texto ? [{ origen: 'sistema' as const, texto: `SITUACIÓN DE LA EMPRESA (lo que hay para resolver hoy; se hace con "accion" y se cuenta en el mensaje): ${situacion.texto}`.slice(0, 1900) }] : []),
    ...(situacion?.datos ?? []).map((texto) => ({ origen: 'sistema' as const, texto: `DATOS PARA DECIDIR: ${texto}`.slice(0, 1900) })),
    ...(contexto.escritoMs !== undefined && contexto.recibidoMs !== undefined
      ? [{ origen: 'sistema' as const, texto: `HORARIOS (hora de Buenos Aires): ${contexto.deCompanero ? `tu compañero ${contexto.deCompanero}` : 'tu jefe'} escribió el mensaje a las ${horaDeMensaje(contexto.escritoMs)} y a vos te llegó a las ${horaDeMensaje(contexto.recibidoMs)}.` }]
      : []),
    ...(conversacion.length ? [{ origen: 'sistema' as const, texto: `CONVERSACIÓN RECIENTE (cada mensaje con la hora en que se escribió):\n${conversacion.join('\n')}`.slice(0, 1800) }] : []),
    ...(contexto.canalDeEmpresa
      ? [
          { origen: 'sistema' as const, texto: `CANAL DE LA EMPRESA: este mensaje lo escribió ${contexto.deCompanero ? `tu compañero ${contexto.deCompanero}` : 'tu jefe'} en el canal del equipo y lo leen todos. Si te toca (te nombró a vos o a tu puesto), contestá corto; si no, no escribas nada. Si querés que otro compañero se entere o haga algo, nombralo en tu respuesta: solo se despierta a quien nombrás.` },
          { origen: 'sistema' as const, texto: sinLeer.length ? `${CABECERA_SIN_LEER}\n${sinLeer.join('\n').slice(-(1900 - CABECERA_SIN_LEER.length))}` : 'LO QUE TODAVÍA NO HABÍAS LEÍDO DEL CANAL: nada.' },
        ]
      : []),
    contexto.deCompanero
      ? { origen: 'tercero' as const, texto: `TU COMPAÑERO ${contexto.deCompanero} ESCRIBIÓ EN EL CANAL: ${mensajeDelJugador.slice(0, 900)}` }
      : { origen: 'dueno' as const, texto: mensajeDelJugador.slice(0, 1000) },
  ];
}


/**
 * Lo que está por pasar en la empresa, con la hora exacta, para que el miembro pueda ponerse un despertador (por ejemplo
 * "cuando llegue la nave"). Los pedidos no se le ofrecen a nadie: se acuerda él, o no se acuerda.
 */
export function agendaParaElMiembro(nucleo: Nucleo, empresaId: string, ahoraMs: number): string {
  const proximos = calendarioVisible(nucleo, empresaId)
    .filter((e) => e.en > ahoraMs)
    .slice(0, 6)
    .map((e) => `${legible(e.tipo)} a las ${horaDeMensaje(e.en)} (pideDespertarEnMs: ${e.en})`);
  return `${recordatorioDePromesas(ahoraMs)} AGENDA DE LA EMPRESA (hora de Buenos Aires): ${proximos.length ? proximos.join('; ') : 'no hay nada agendado'}.`;
}

/**
 * Los datos para cumplir una promesa: la hora de ahora y cómo ponerse un despertador. Va primero para que nunca se corte.
 * No dice cuándo ni si avisar: eso lo decide cada miembro; solo le da la forma de acordarse.
 */
export function recordatorioDePromesas(ahoraMs: number): string {
  return `AHORA: ${horaDeMensaje(ahoraMs)} (hora de Buenos Aires; en ms: ${ahoraMs}). PROMESAS: si decís que vas a avisar o hacer algo más tarde ("te aviso", "después te cuento"), nadie más te lo va a recordar y sin despertador no lo vas a hacer: pedí que te despierten con "pideDespertarEnMs" (el número exacto de la agenda, o la hora que elijas sumándole a AHORA) y escribí en tu mensaje qué vas a hacer.`;
}

export const duenoDeCharla = EMPRESA_DEL_JUGADOR;

export const INSTRUCCIONES_DE_BIENVENIDA = [
  'Es tu primer contacto con tu jefe o jefa, que recién creó su empresa en un juego de gestión de una empresa espacial. Escribí tu mensaje en el campo "mensaje" (para: el id de tu jefe o jefa), en castellano rioplatense, en primera persona, en 2 a 4 frases.',
  'Presentate con tu nombre y tu puesto, con tus palabras y a tu manera, y decile qué ves de la empresa según las novedades. Usá SOLO esos datos: no inventes clientes, cifras, equipos ni antecedentes de la empresa. No des órdenes ni prometas lo que no te toca.',
  'No hagas nada más que escribir ese mensaje.',
].join('\n');

/** Lo que se le cuenta a un miembro recién nacido para que se presente: la empresa y cómo está el equipo. Nada de rasgos. */
export function novedadesDeBienvenida(empresa: string, rubro: string): EntradaDeDespertar['novedades'] {
  return [
    { origen: 'sistema', texto: `EMPRESA: ${empresa}. Rubro: ${rubro}. Recién se creó y tu jefe o jefa entra por primera vez; todavía no te escribió nada: el primer mensaje lo mandás vos.` },
    { origen: 'sistema', texto: 'EQUIPO: por ahora sos la única persona de la empresa, además de tu jefe o jefa. Sumar gente es parte de tu trabajo: cuando tu jefe o jefa te diga que hace falta alguien, vos publicás el aviso del puesto y evaluás a los candidatos.' },
  ];
}

export const INSTRUCCIONES_DE_DESPEGUE = [
  'Acabás de despegar con la nave de la empresa en tu primer viaje, en un juego de gestión de una empresa espacial. Escribile a tu jefe o jefa en el campo "mensaje" (para: el id de tu jefe o jefa), en castellano rioplatense, en primera persona, en 1 a 3 frases.',
  'Contale que despegaste y cuánto falta para llegar, con tus palabras y a tu manera. Usá SOLO los datos de las novedades: no inventes carga, cifras ni problemas del viaje. No pidas nada ni prometas lo que no te toca. No hagas nada más que escribir ese mensaje.',
].join('\n');

/** Lo que se le cuenta al piloto que despega: a dónde va y cuánto tarda. Nada de rasgos. */
export function novedadesDeDespegue(duracionMs: number): EntradaDeDespertar['novedades'] {
  const dias = Math.max(1, Math.round(duracionMs / 86_400_000));
  return [{ origen: 'sistema', texto: `VIAJE: despegaste de la Tierra rumbo a la Luna con un envío de la empresa. Llegan en unos ${dias} día${dias === 1 ? '' : 's'}. Tu jefe o jefa no te escribió nada: el aviso lo mandás vos por tu cuenta.` }];
}
