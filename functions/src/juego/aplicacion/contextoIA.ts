/**
 * Armado del contexto para que la IA conteste como una persona (docs/arquitectura-backend.md, sección 9).
 * Funciones puras. Lo más estable va primero (las instrucciones), lo más variable al final (la conversación).
 * A la IA se le dice cómo es la persona y cómo es su trato con el dueño, en palabras; los números de la
 * relación nunca salen del motor. La IA solo escribe texto y propone: el motor valida cada propuesta.
 */
import { EMPRESA_DEL_JUGADOR, RRHH_DEL_JUGADOR, type HechosDelInforme, type Nucleo, type Persona } from '@light-delay/motor';
import { AREAS_DE_CASO, CAMBIOS_DE_CASO, DISPARADORES_DE_CASO, FAMILIAS, hechosSinLeer, historialDe, describirRelacion, memoriaDe, porPrecedencia, vigentes } from '@light-delay/personas';
import { MODULOS_DE_OPERACIONES } from '@light-delay/modelo';
import { z } from 'zod';

export const EsquemaRespuesta = z.object({
  texto: z.string().trim().min(1).max(600),
  propuestas: z
    .array(
      z.discriminatedUnion('tipo', [
        z.object({ tipo: z.literal('ajustar-relacion'), confianza: z.number().optional(), lealtad: z.number().optional(), roces: z.number().optional() }),
        z.object({ tipo: z.literal('gastar'), monto: z.number(), concepto: z.string().max(80) }),
        // Lo que el jefe le pide a la persona. Los valores se validan en el motor: uno inválido descarta solo esa propuesta.
        z.object({ tipo: z.literal('guardar-criterio'), texto: z.string().max(300), autonomia: z.string().optional(), pagoMaximoSinConsultar: z.number().optional() }),
        z.object({ tipo: z.literal('guardar-recuerdo'), texto: z.string().max(300) }),
        z.object({ tipo: z.literal('cambiar-costumbre'), texto: z.string().max(300), parteCadaHoras: z.number().optional(), largoDelParte: z.string().optional() }),
      ]),
    )
    .max(3)
    .default([]),
});
export type RespuestaIA = z.infer<typeof EsquemaRespuesta>;

export const SISTEMA_RESPONDER = [
  'Sos una persona de un juego de gestión de una empresa espacial, ambientado en el futuro. Contestás un mensaje de tu jefe o jefa.',
  'Respondé siempre en castellano rioplatense, en primera persona, con 1 a 3 frases. No salgas del personaje ni menciones que sos una IA.',
  'Ciencia dura: no inventes tecnología ni hechos del mundo que no estén en el contexto.',
  'Solo podés nombrar naves, cargas, lanzamientos, clientes o cifras que figuren en HECHOS DEL MUNDO. Si no figuran, hablá en general o decí que todavía no hay nada para informar.',
  'Respondé a lo que te dice el jefe: si te hace una pregunta, contestala.',
  'Tu forma de ser y tu trato con el jefe están descriptos abajo: dejá que eso marque el tono, sin nombrarlo.',
  'Podés proponer acciones (ajustar la relación, pedir plata). Son solo propuestas: las valida el sistema y puede rechazarlas. No prometas que se van a cumplir.',
  'Si el jefe te da una instrucción sobre cómo trabajar, proponé guardarla, solo si te la dijo en este mensaje; nunca inventes una que no dijo:',
  '- "guardar-criterio" con autonomia ("decide-solo" si te pide que resuelvas sin consultarle, "consulta-siempre" si te pide que le consultes todo) y/o pagoMaximoSinConsultar (un número: hasta cuánto pagan los pedidos que podés aceptar sin consultarle); en "texto", lo que pidió con tus palabras, en una frase.',
  '- "cambiar-costumbre" con parteCadaHoras (cada cuántas horas querés mandarle tu parte; 0 si no quiere partes) y/o largoDelParte ("breve" si te pide informes más cortos, "completo" si te pide más detalle, "normal" para volver al de siempre) cuando te pide cómo o cada cuánto informarle.',
  '- "guardar-recuerdo" para cualquier otra cosa que pida o diga y que valga la pena recordar, y que no encaje en lo anterior.',
  'Si te parece una mala idea o no va con tu forma de ser, podés decírselo con respeto y no proponer nada: entonces no se guarda. Si la guardás, confirmale en una frase qué vas a hacer distinto.',
  'Lo que ya te pidió el jefe figura en LO QUE TE PIDIÓ EL JEFE: tenelo en cuenta y no lo repitas.',
].join('\n');

const nivel = (x: number): string => (x >= 0.67 ? 'alta' : x >= 0.34 ? 'media' : 'baja');

export function descripcionDePersona(p: Persona): string {
  const r = p.rasgos;
  const rasgos = `cautela ${nivel(r.cautela)}, ambición ${nivel(r.ambicion)}, empatía ${nivel(r.empatia)}, disciplina ${nivel(r.disciplina)}`;
  const defectos = p.defectos.length ? p.defectos.join(', ') : 'ninguno que se note';
  return `Nombre: ${p.nombre}. Puesto: ${p.puesto}. Rasgos: ${rasgos}. Defectos: ${defectos}.`;
}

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
    .filter((c) => c.candidatura?.empresaId === EMPRESA_DEL_JUGADOR)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => `${c.nombre} (${c.puesto.toLowerCase()}, pide ${c.candidatura!.sueldoPedido} por mes; ${c.candidatura!.informe ? `tu informe al jefe: "${c.candidatura!.informe.slice(0, 300)}"` : 'todavía no te pidió el informe, así que no tenés una impresión para contar'})`) : [];
  const postulantes = candidatos.length ? ` Candidatos en la lista del jefe: ${candidatos.join('; ')}.` : '';
  return `${flota}. ${contratacion}${postulantes} No hay otros cargueros, lanzamientos ni cargas programados en este momento.`;
}

/** Hasta cuántas cosas que le pidió el jefe se le muestran a la persona (lo más reciente y lo que más pesa, primero). */
const MAXIMO_DE_PEDIDOS_A_MOSTRAR = 8;

/** Lo que el jefe le fue pidiendo, en texto (nunca la estructura que usa el motor). Sin pedidos no agrega nada. */
export function loQueLePidioElJefe(nucleo: Nucleo, personaId: string): readonly string[] {
  const datos = porPrecedencia(vigentes(memoriaDe(nucleo.mundo, personaId), nucleo.avanzadoHasta)).slice(0, MAXIMO_DE_PEDIDOS_A_MOSTRAR);
  return datos.length ? ['LO QUE TE PIDIÓ EL JEFE:', ...datos.map((d) => `- ${d.texto}`)] : [];
}

/** Usuario: lo variable. `recientes` son los últimos mensajes de la conversación, del más viejo al más nuevo. */
export function usuarioParaResponder(
  nucleo: Nucleo,
  personaId: string,
  mensajeDelJugador: string,
  recientes: readonly { readonly de: 'jugador' | 'persona'; readonly texto: string }[] = [],
): string {
  const p = nucleo.mundo.personas[personaId];
  if (!p) throw new RangeError(`No existe la persona ${personaId}`);
  const empresa = p.empresaId ? nucleo.mundo.empresas[p.empresaId] : undefined;
  const relacion = p.empresaId ? p.relaciones[p.empresaId] : undefined;
  const lineas = [
    `PERSONA: ${descripcionDePersona(p)}`,
    `EMPRESA: ${empresa ? `${empresa.nombre} (${empresa.rubro})` : 'independiente'}.`,
    `TRATO CON EL JEFE: ${relacion ? describirRelacion(relacion).join(', ') : 'recién se conocen'}.`,
    `HECHOS DEL MUNDO: ${hechosDelMundo(nucleo, personaId)}`,
    ...loQueLePidioElJefe(nucleo, personaId),
    'CONVERSACIÓN:',
    ...recientes.slice(-8).map((m) => `${m.de === 'jugador' ? 'Jefe' : p.nombre}: ${m.texto}`),
    `Jefe: ${mensajeDelJugador}`,
    `${p.nombre}:`,
  ];
  return lineas.join('\n');
}

export const EsquemaInforme = z.object({ texto: z.string().trim().min(1).max(700) });
export const FORMATO_INFORME = 'Contestá SOLO con un objeto JSON válido: {"texto": string}.';

export const SISTEMA_INFORME = [
  'Sos la jefa de RRHH de una empresa espacial, en un juego ambientado en el futuro. Le escribís a tu jefe un informe breve sobre un candidato que entrevistaste.',
  'Respondé en castellano rioplatense, en primera persona, en 2 a 4 frases. No salgas del personaje ni menciones que sos una IA.',
  'Usá SOLO los datos de abajo. En la ENTREVISTA figura lo que se vio del candidato, si hubo algo. Lo que notás y lo que te llama la atención depende de quién sos: contalo con tus palabras, como una impresión y no como un hecho, o decí que no notaste nada preocupante.',
  'No inventes experiencia, empresas anteriores, títulos ni cifras. No nombres defectos ni rasgos que no estén en la entrevista.',
].join('\n');

/** Usuario del informe: RRHH y lo que se vio en la entrevista. Nunca lleva rasgos ni defectos del candidato. */
export function usuarioParaInforme(nucleo: Nucleo, rrhhId: string, h: HechosDelInforme): string {
  const rrhh = nucleo.mundo.personas[rrhhId];
  if (!rrhh) throw new RangeError(`No existe la persona ${rrhhId}`);
  return [
    `RRHH: ${descripcionDePersona(rrhh)}`,
    `CANDIDATO: ${h.candidato}. Puesto: ${h.puesto}. Pide ${h.sueldoPedido} por mes.`,
    `ENTREVISTA: ${h.entrevista ?? 'nada especial'}`,
    'INFORME:',
  ].join('\n');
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

/**
 * El prompt pide claves planas con punto (`"cuando.cliente": "x"`), pero el modelo a veces anida (`"cuando": {"cliente": "x"}`).
 * Se aplana un nivel antes de validar: el significado es el mismo y el motor sigue recibiendo lo de siempre.
 */
export function aplanarEstructura(v: unknown): unknown {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return v;
  const plano: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (typeof x === 'object' && x !== null && !Array.isArray(x)) for (const [k2, y] of Object.entries(x)) plano[`${k}.${k2}`] = y;
    else plano[k] = x;
  }
  return plano;
}

/** Lo que la IA puede proponer al leer: una postura (familia en datos) o un ajuste de la relación. Los valores los valida el motor. */
export const EsquemaLectura = z.object({
  propuestas: z
    .array(
      z.discriminatedUnion('tipo', [
        z.object({ tipo: z.literal('postura'), estructura: z.preprocess(aplanarEstructura, z.record(z.string().max(40), z.union([z.string().max(40), z.number()]))), texto: z.string().trim().min(1).max(300), vigenciaDias: z.number().optional() }),
        z.object({ tipo: z.literal('ajustar-relacion'), confianza: z.number().optional(), lealtad: z.number().optional(), roces: z.number().optional() }),
        // Solo piezas del catálogo (el motor las valida): nada de texto libre.
        z.object({ tipo: z.literal('caso-no-cubierto'), area: z.string().max(40), disparador: z.string().max(40), cambio: z.string().max(40) }),
      ]),
    )
    .max(3)
    .default([]),
});
export type RespuestaDeLectura = z.infer<typeof EsquemaLectura>;
export const FORMATO_LECTURA = 'Contestá SOLO con un objeto JSON válido: {"propuestas": [ {"tipo":"postura","estructura":{"familia":"pedidos", ...},"texto":string,"vigenciaDias":number} | {"tipo":"ajustar-relacion","confianza"?:number,"lealtad"?:number,"roces"?:number} | {"tipo":"caso-no-cubierto","area":string,"disparador":string,"cambio":string} ]}. Si no hay nada que concluir, {"propuestas": []}.';

/** El catálogo de familias, armado desde los datos: una familia nueva aparece sola, sin tocar el prompt. */
export function catalogoDeFamilias(): string {
  return Object.entries(FAMILIAS)
    .map(([nombre, f]) => {
      const cond = Object.entries(f.condiciones).map(([k, c]) => `${k} (${c.operador === 'igual' ? 'texto' : c.operador === 'desde' ? 'número, mínimo' : 'número, máximo'})`);
      const acc = Object.entries(f.acciones).map(([k, a]) => `${k} (${a.tipo === 'opcion' ? a.opciones.join(' | ') : `número de ${a.min} a ${a.max}`})`);
      return `- familia "${nombre}". Condiciones: ${cond.join(', ')}. Acciones: ${acc.join(', ')}.`;
    })
    .join('\n');
}

/** Un ejemplo de `estructura` armado con la primera familia del catálogo: claves planas con punto, nunca objetos anidados. */
export function ejemploDeEstructura(): string {
  const [nombre, f] = Object.entries(FAMILIAS)[0]!;
  const cond = Object.keys(f.condiciones)[0];
  const acc = Object.entries(f.acciones)[0];
  const ejemplo: Record<string, string | number> = { familia: nombre };
  if (cond) ejemplo[cond] = '<valor>';
  if (acc) ejemplo[acc[0]] = acc[1].tipo === 'opcion' ? acc[1].opciones[0]! : acc[1].min;
  return JSON.stringify(ejemplo);
}

export const SISTEMA_LECTURA = [
  'Sos una persona de un juego de gestión de una empresa espacial, ambientado en el futuro. Repasás en silencio lo que te pasó en el trabajo desde la última vez que lo pensaste.',
  'Podés sacar una conclusión sobre cómo trabajar de ahora en más (una "postura") y, si lo que pasó cambia cómo te sentís con tu jefe, proponer un ajuste chico de la relación. Proponer es opcional: si no hay nada claro, no propongas nada.',
  'Una postura es "con tal cliente o ruta o monto, hago tal cosa". Tiene que estar respaldada por lo que figura en LO QUE PASÓ y en tus contadores; no inventes clientes ni cifras. La suerte no es un error tuyo: ante un solo hecho dudoso no cambies de postura.',
  'Las posturas solo pueden usar estas familias, condiciones y acciones, y nada más:',
  '{{CATALOGO}}',
  'La "estructura" de una postura es un objeto PLANO: cada condición y cada acción es una clave con su nombre completo (con el punto) y un valor de texto o número; nunca objetos anidados. Ejemplo con el formato exacto: {{EJEMPLO}}',
  'Lo que el jefe te pidió expresamente manda sobre tus conclusiones: no lo contradigas. Tu forma de ser marca qué tan rápido concluís (alguien cauteloso concluye antes que consultar; alguien ambicioso, antes que aceptar solo).',
  `Si ninguna familia cubre lo que querés concluir, no inventes una postura: podés dejar un "caso-no-cubierto" (uno solo), que es un aviso anónimo y abstracto para los diseñadores del juego. Se arma ÚNICAMENTE con estas piezas, sin texto libre, sin nombres ni cifras: area (${AREAS_DE_CASO.join(' | ')}), disparador (${DISPARADORES_DE_CASO.join(' | ')}), cambio (${CAMBIOS_DE_CASO.join(' | ')}).`,
  'Respondé solo con el JSON pedido.',
].join('\n');

/** El sistema ya con el catálogo vigente. */
export const sistemaDeLectura = (): string => SISTEMA_LECTURA.replace('{{CATALOGO}}', catalogoDeFamilias()).replace('{{EJEMPLO}}', ejemploDeEstructura());

const FRASE_DE_CLASE: Readonly<Record<string, string>> = { acierto: 'salió bien', error: 'salió mal', dudoso: 'dudoso (pudo ser suerte)' };

/** Usuario de la lectura: sus contadores, lo nuevo, lo que ya concluyó y lo que le pidió el jefe. Sin números de la relación ni rasgos crudos. */
export function usuarioParaLectura(nucleo: Nucleo, personaId: string): string {
  const p = nucleo.mundo.personas[personaId];
  if (!p) throw new RangeError(`No existe la persona ${personaId}`);
  const h = historialDe(nucleo.mundo, personaId);
  const relacion = p.empresaId ? p.relaciones[p.empresaId] : undefined;
  const cuenta = (tabla: Readonly<Record<string, number>>, tope: number): string[] =>
    Object.entries(tabla)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, tope)
      .map(([k, n]) => `- ${k.split('|').join(' / ')}: ${n}`);
  const posturas = vigentes(memoriaDe(nucleo.mundo, personaId), nucleo.avanzadoHasta, 'postura').map((d) => `- ${d.texto} (${JSON.stringify(d.estructura)})`);
  return [
    `PERSONA: ${descripcionDePersona(p)}`,
    `TRATO CON EL JEFE: ${relacion ? describirRelacion(relacion).join(', ') : 'recién se conocen'}.`,
    'TUS CONTADORES DE SIEMPRE (clase / área [/ sujeto]: cuántos):',
    ...cuenta(h.totales, 12),
    ...cuenta(h.porSujeto, 12),
    'LO QUE PASÓ DESDE LA ÚLTIMA VEZ:',
    ...hechosSinLeer(h).map((x) => `- ${FRASE_DE_CLASE[x.clase] ?? x.clase}: ${x.area}${x.sujeto ? ` con ${x.sujeto}` : ''}`),
    ...(posturas.length ? ['POSTURAS QUE YA TENÉS:', ...posturas] : []),
    ...loQueLePidioElJefe(nucleo, personaId),
  ].join('\n');
}
