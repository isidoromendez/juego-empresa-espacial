/**
 * La charla del jugador con un miembro del equipo, a través del proveedor de personas (etapa 4e). El juego solo arma
 * lo que le toca: los hechos del mundo, la conversación reciente, qué funciones del juego puede proponer la persona
 * (el gasto) y qué claves tienen los criterios y costumbres que el dueño le deja dichos. Quién es la persona, cómo se
 * lleva con el dueño y qué recuerda lo sabe el proveedor; el motor valida lo que la persona propone.
 */
import type { EntradaDeDespertar, Funcion } from '@light-delay/contrato';
import { AUTORIDAD_DE_GASTO, EMPRESA_DEL_JUGADOR, type HechosDelInforme, type Nucleo } from '@light-delay/motor';
import { hechosDelMundo } from './contextoIA.js';

export const FUNCION_GASTAR = 'gastar';

/** Las claves que el juego entiende de lo que el dueño le pide a un miembro (el motor las lee con `criteriosDe`/`costumbresDe`). */
export const MEMORIA_PERMITIDA = { criterio: ['autonomia', 'pagoMaximoSinConsultar'], costumbre: ['parteCadaHoras', 'largoDelParte', 'tiempoDeRespuestaS'] } as const;

export const INSTRUCCIONES_DE_CHARLA = [
  'Contestás un mensaje de tu jefe o jefa en un juego de gestión de una empresa espacial de ciencia ficción dura. Respondé con 1 a 3 frases en el campo "mensaje" (para: el id de tu jefe o jefa).',
  'Solo podés nombrar naves, cargas, lanzamientos, clientes o cifras que figuren en HECHOS DEL MUNDO. Si no figuran, hablá en general o decí que todavía no hay nada para informar. No inventes tecnología ni hechos.',
  'Respondé a lo que te dice: si te hace una pregunta, contestala. Dejá que tu forma de ser y tu trato con él o ella marquen el tono, sin nombrarlos.',
  'Si te da una instrucción sobre cómo trabajar (solo si te la dijo en este mensaje; nunca inventes una), guardala:',
  '- "guardarCriterio": estructura con "autonomia" ("decide-solo" si te pide que resuelvas sin consultarle, "consulta-siempre" si te pide que le consultes todo) y/o "pagoMaximoSinConsultar" (un número: hasta cuánto pagan los pedidos que podés aceptar sin consultarle); en "texto", lo que pidió con tus palabras.',
  '- "guardarCostumbre": estructura con "tiempoDeRespuestaS" (cuántos segundos tardás en contestar los mensajes, entre 5 y 3600; es tu hábito, cambialo si el jefe te pide contestar más rápido o más tranquilo), "parteCadaHoras" (cada cuántas horas querés mandarle tu parte; 0 si no quiere partes) y/o "largoDelParte" ("breve" si pide informes más cortos, "completo" si pide más detalle, "normal" para volver al de siempre).',
  '- "guardarRecuerdo" para cualquier otra cosa que pida o diga y que valga la pena recordar.',
  'Si te parece una mala idea o no va con tu forma de ser, podés decírselo con respeto y no guardar nada. Si la guardás, confirmale en una frase qué vas a hacer distinto. Lo que ya te pidió figura en lo que recordás: no lo repitas.',
  'Podés proponer ajustar tu relación con él o ella ("ajustarRelacion") si lo que te dijo te hizo sentir distinto. Son solo propuestas: las valida el sistema y puede rechazarlas; no prometas que se van a cumplir.',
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

/** Lo que se le cuenta a la persona además de lo que ella ya sabe de sí misma: los hechos del mundo y la charla de hasta ahora. */
export function novedadesDeCharla(nucleo: Nucleo, personaId: string, mensajeDelJugador: string, recientes: readonly { readonly de: 'jugador' | 'persona'; readonly texto: string }[], enCanalDeEmpresa = false): EntradaDeDespertar['novedades'] {
  const p = nucleo.mundo.personas[personaId];
  const empresa = p?.empresaId ? nucleo.mundo.empresas[p.empresaId] : undefined;
  const conversacion = recientes.slice(-8).map((m) => `${m.de === 'jugador' ? 'Jefe' : (p?.nombre ?? 'Vos')}: ${m.texto}`);
  return [
    { origen: 'sistema', texto: `EMPRESA: ${empresa ? `${empresa.nombre} (${empresa.rubro})` : 'independiente'}.` },
    { origen: 'sistema', texto: `HECHOS DEL MUNDO: ${hechosDelMundo(nucleo, personaId)}`.slice(0, 1800) },
    ...(conversacion.length ? [{ origen: 'sistema' as const, texto: `CONVERSACIÓN RECIENTE:\n${conversacion.join('\n')}`.slice(0, 1800) }] : []),
    ...(enCanalDeEmpresa ? [{ origen: 'sistema' as const, texto: 'CANAL DE LA EMPRESA: este mensaje lo escribió tu jefe para todo el equipo y lo leen todos tus compañeros. Si te toca (te nombró a vos o a tu puesto), contestá corto; si no, no escribas nada.' }] : []),
    { origen: 'dueno', texto: mensajeDelJugador.slice(0, 1000) },
  ];
}

export const duenoDeCharla = EMPRESA_DEL_JUGADOR;

export const INSTRUCCIONES_DE_INFORME = [
  'Tu jefe o jefa te pidió un informe sobre un candidato que entrevistaste, en un juego de gestión de una empresa espacial. Escribilo en el campo "mensaje" (para: el id de tu jefe o jefa), en castellano rioplatense, en primera persona, en 2 a 4 frases.',
  'Usá SOLO los datos de las novedades. En la ENTREVISTA figura lo que se vio del candidato, si hubo algo. Lo que notás y lo que te llama la atención depende de quién sos: contalo con tus palabras, como una impresión y no como un hecho, o decí que no notaste nada preocupante.',
  'No inventes experiencia, empresas anteriores, títulos ni cifras. No nombres defectos ni rasgos que no estén en la entrevista. No hagas nada más que escribir el informe.',
].join('\n');

/** Lo que se le cuenta a la jefa de RRHH para su informe: el pedido del jefe y lo que se vio del candidato. Nunca rasgos ni defectos. */
export function novedadesDeInforme(h: HechosDelInforme): EntradaDeDespertar['novedades'] {
  return [
    { origen: 'sistema', texto: `CANDIDATO: ${h.candidato}. Puesto: ${h.puesto}. Pide ${h.sueldoPedido} por mes.` },
    { origen: 'sistema', texto: `ENTREVISTA: ${h.entrevista ?? 'nada especial'}` },
    { origen: 'dueno', texto: `Contame qué te pareció ${h.candidato}.` },
  ];
}
