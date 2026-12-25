/**
 * La charla del jugador con un miembro del equipo, a través del proveedor de personas (etapa 4e). El juego solo arma
 * lo que le toca: los hechos del mundo, la conversación reciente, qué funciones del juego puede proponer la persona
 * (el gasto) y qué claves tienen los criterios y costumbres que el dueño le deja dichos. Quién es la persona, cómo se
 * lleva con el dueño y qué recuerda lo sabe el proveedor; el motor valida lo que la persona propone.
 */
import type { EntradaDeDespertar, Funcion } from '@light-delay/contrato';
import { AUTORIDAD_DE_GASTO, EMPRESA_DEL_JUGADOR, calendarioVisible, candidatosDe, navesEsperandoDecision, type HechosDelInforme, type MensajeDelEquipo, type Nucleo } from '@light-delay/motor';
import { hechosDelMundo } from './contextoIA.js';
import { legible } from './eventos.js';
import { accionesParaEntidades, type AccionesOfrecidas } from './accionesDelMundo.js';

export const FUNCION_GASTAR = 'gastar';

/** Las claves que el juego entiende de lo que el dueño le pide a un miembro (el motor las lee con `criteriosDe`/`costumbresDe`). */
export const MEMORIA_PERMITIDA = { criterio: ['autonomia', 'pagoMaximoSinConsultar'], costumbre: ['parteCadaHoras', 'largoDelParte', 'tiempoDeRespuestaS'] } as const;

export const INSTRUCCIONES_DE_CHARLA = [
  'Contestás un mensaje de tu jefe o jefa en un juego de gestión de una empresa espacial de ciencia ficción dura. Respondé con 1 a 3 frases en el campo "mensaje" (para: el id de tu jefe o jefa).',
  'Solo podés nombrar naves, cargas, lanzamientos, clientes o cifras que figuren en HECHOS DEL MUNDO. Si no figuran, hablá en general o decí que todavía no hay nada para informar. No inventes tecnología ni hechos.',
  'Respondé a lo que te dice: si te hace una pregunta, contestala. Dejá que tu forma de ser y tu trato con él o ella marquen el tono, sin nombrarlos.',
  'Si te da una instrucción sobre cómo trabajar (solo si te la dijo en este mensaje; nunca inventes una), guardala:',
  '- "guardarCriterio": estructura con "autonomia" ("decide-solo" si te pide que resuelvas sin consultarle, "consulta-siempre" si te pide que le consultes todo) y/o "pagoMaximoSinConsultar" (un número: hasta cuánto pagan los pedidos que podés aceptar sin consultarle); en "texto", lo que pidió con tus palabras.',
  '- "guardarCostumbre": estructura con "tiempoDeRespuestaS" (segundos que tardás en contestar, 5 a 3600; cambialo si te piden contestar más rápido o más tranquilo), "parteCadaHoras" (cada cuántas horas mandás tu parte; 0 si no quiere partes), y/o "largoDelParte" ("breve", "completo" o "normal" para volver al de siempre).',
  '- Si te piden que te avisen de algo, anotalo con "anotarInteres"; para dejar de ocuparte de algo, "bajarInteres" con su id.',
  '- "guardarRecuerdo" para cualquier otra cosa que pida o diga y que valga la pena recordar.',
  'Si te parece una mala idea o no va con tu forma de ser, podés decírselo con respeto y no guardar nada. Si la guardás, confirmale en una frase qué vas a hacer distinto. Lo que ya te pidió figura en lo que recordás: no lo repitas.',
  'Podés proponer ajustar tu relación con él o ella ("ajustarRelacion") si lo que te dijo te hizo sentir distinto. Son solo propuestas: el sistema las valida y puede rechazarlas; no prometas nada.',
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
export function situacionDeLaEmpresa(nucleo: Nucleo, empresaId: string, ahoraMs: number): AccionesOfrecidas {
  const pedidos = Object.values(nucleo.mundo.pedidos ?? {})
    .filter((p) => p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, MAX_COSAS_EN_LA_SITUACION)
    .map((p) => ({ tipo: 'pedido', id: p.id }));
  const candidatos = candidatosDe(nucleo.mundo, empresaId).slice(0, MAX_COSAS_EN_LA_SITUACION).map((c) => ({ tipo: 'persona', id: c.id }));
  const naves = navesEsperandoDecision(nucleo, empresaId).slice(0, MAX_COSAS_EN_LA_SITUACION).map((n) => ({ tipo: 'activo', id: n.activoId }));
  // En la charla, conseguir a alguien nuevo siempre se puede pedir (no hace falta que haya un pedido trabado).
  const a = accionesParaEntidades(nucleo, empresaId, [...pedidos, ...candidatos, ...naves], ahoraMs, { avisoSiempre: true });
  const avisos = Object.values(nucleo.mundo.avisos ?? {}).filter((x) => x.empresaId === empresaId && x.estado === 'abierto');
  const deAvisos = avisos.length ? ` Avisos abiertos para conseguir gente: ${avisos.map((x) => `${x.puesto} (llegaron ${x.recibidos} de ${x.esperados})`).join('; ')}.` : ' No hay avisos abiertos.';
  return { ...a, texto: `${a.texto || 'Hoy no hay pedidos, candidatos ni naves esperando una decisión.'}${deAvisos} Si la empresa necesita sumar a alguien, se puede publicar un aviso con "accion" (el puesto lo elegís vos).` };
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
    ...(empresa && p?.empresaId ? [{ origen: 'sistema' as const, texto: agendaParaElMiembro(nucleo, p.empresaId, nucleo.avanzadoHasta).slice(0, 900) }] : []),
    { origen: 'sistema', texto: `HECHOS DEL MUNDO: ${hechosDelMundo(nucleo, personaId)}`.slice(0, 1800) },
    ...(situacion?.texto ? [{ origen: 'sistema' as const, texto: `SITUACIÓN DE LA EMPRESA (lo que hay para resolver hoy; se hace con "accion" y se cuenta en el mensaje): ${situacion.texto}`.slice(0, 1900) }] : []),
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
  return `AGENDA DE LA EMPRESA (hora de Buenos Aires): ${proximos.length ? proximos.join('; ') : 'no hay nada agendado'}. Si prometés hacer algo más tarde (por ejemplo cuando llegue una nave), pedí que te despierten con "pideDespertarEnMs" (el número exacto de la agenda, o la hora que elijas) y escribí en tu mensaje qué vas a hacer: es tu forma de acordarte. Nadie más te lo va a recordar.`;
}

export const duenoDeCharla = EMPRESA_DEL_JUGADOR;

export const INSTRUCCIONES_DE_INFORME = [
  'Tu jefe o jefa te pidió un informe sobre un candidato que entrevistaste, en un juego de gestión de una empresa espacial. Escribilo en el campo "mensaje" (para: el id de tu jefe o jefa), en castellano rioplatense, en primera persona, en 2 a 4 frases.',
  'Usá SOLO los datos de las novedades. En la ENTREVISTA figura lo que se vio del candidato, si hubo algo. Lo que notás y lo que te llama la atención depende de quién sos: contalo con tus palabras, como una impresión y no como un hecho, o decí que no notaste nada preocupante.',
  'No inventes experiencia, empresas anteriores, títulos ni cifras. No nombres defectos ni rasgos que no estén en la entrevista. No hagas nada más que escribir el informe.',
].join('\n');

export const INSTRUCCIONES_DE_BIENVENIDA = [
  'Es tu primer contacto con tu jefe o jefa, que recién creó su empresa en un juego de gestión de una empresa espacial. Escribí tu mensaje en el campo "mensaje" (para: el id de tu jefe o jefa), en castellano rioplatense, en primera persona, en 2 a 4 frases.',
  'Presentate con tu nombre y tu puesto, con tus palabras y a tu manera, y decile qué ves de la empresa según las novedades. Usá SOLO esos datos: no inventes clientes, cifras, equipos ni antecedentes de la empresa. No des órdenes ni prometas lo que no te toca.',
  'No hagas nada más que escribir ese mensaje.',
].join('\n');

/** Lo que se le cuenta a un miembro recién nacido para que se presente: la empresa y cómo está el equipo. Nada de rasgos. */
export function novedadesDeBienvenida(empresa: string, rubro: string): EntradaDeDespertar['novedades'] {
  return [
    { origen: 'sistema', texto: `EMPRESA: ${empresa}. Rubro: ${rubro}. Recién se creó y tu jefe o jefa entra por primera vez.` },
    { origen: 'sistema', texto: 'EQUIPO: por ahora sos la única persona de la empresa, además de tu jefe o jefa. Para sumar gente, tu jefe o jefa publica un aviso del puesto que hace falta en la pantalla Equipo (todavía no podés publicarlo vos).' },
  ];
}

/** Lo que se le cuenta a la jefa de RRHH para su informe: el pedido del jefe y lo que se vio del candidato. Nunca rasgos ni defectos. */
export function novedadesDeInforme(h: HechosDelInforme): EntradaDeDespertar['novedades'] {
  return [
    { origen: 'sistema', texto: `CANDIDATO: ${h.candidato}. Puesto: ${h.puesto}. Pide ${h.sueldoPedido} por mes.` },
    { origen: 'sistema', texto: `ENTREVISTA: ${h.entrevista ?? 'nada especial'}` },
    { origen: 'dueno', texto: `Contame qué te pareció ${h.candidato}.` },
  ];
}
