/**
 * El gerente de operaciones decide (paso 2 del plan de los miembros). Dos momentos:
 * - `REVISION_DE_PEDIDO`: mira un pedido nuevo. Si puede cumplirlo (hay una nave libre en el origen y, desde
 *   la Tierra, un piloto libre) lo acepta o se lo consulta al dueño, según su personalidad y lo que el dueño
 *   le dejó dicho. Si todavía no puede, vuelve a mirar más tarde mientras el pedido siga vigente.
 * - `DECISION_DE_NAVE`: una nave quedó en la Luna terminando de descargar. Espera una carga de vuelta o la
 *   manda vacía, según cuánta paciencia tenga. Reemplaza al regreso fijo a las 84 horas.
 *
 * Además, el gerente manda su parte (`PARTE_DEL_MIEMBRO`): un resumen corto de lo que pasó desde el anterior. Por
 * defecto uno por día; cada cuánto lo manda es una costumbre suya que el dueño puede moldear (`parteCadaHoras`).
 *
 * Lo que resuelve sale como `resolvio-un-miembro` (informativo); lo que consulta, como `consulta-de-miembro`
 * (decisión). Todavía falta que el jugador pueda ver los informativos (paso 3) y contestar las consultas
 * hablando con el miembro (paso 4); mientras tanto el dueño puede aceptar pedidos como siempre. El piloto
 * todavía no aporta las condiciones del espacio: no hay clima espacial en el motor. Todo propuesta.
 */
import { PARTE_DEL_MIEMBRO, agendarDespertadorPropio } from './calendario.js';
import { verificarAceptacion } from './errores.js';
import { type Manejador, type NuevoEvento, type Salida, agendar } from './agenda.js';
import { type Criterios, PARTE_POR_DEFECTO_HORAS, REVISION_DE_NAVE_MS, gerenteDe } from './gerencia.js';
import type { DatosMundo, Nucleo, Pedido, Persona, TareaSumada } from './nucleo.js';
import { alcanzaElCombustible, faltanteParaVolver } from './combustibleDeNaves.js';
import { DECISION_DE_NAVE, REGRESO_DE_NAVE, REGRESO_MS, REVISION_DE_PEDIDO, PedidoInvalido, aceptarPedido, origenDe, pedidosDe } from './pedidos.js';
import { sitioDeActivo } from './rutas.js';

const HORA = 3_600_000;
/** Si todavía no puede cumplir un pedido, lo vuelve a mirar cada tanto (propuesta). */
export const REINTENTO_DE_PEDIDO_MS = 6 * HORA;

/** Una nave libre en el origen del pedido y el piloto que la lleva (el que ya está a bordo, o uno libre si sale de la Tierra). */
function conQueCumplirlo(mundo: DatosMundo, p: Pedido): { readonly activoId: string; readonly pilotoId: string } | null {
  const origen = origenDe(p);
  const naves = Object.values(mundo.activos)
    .filter((a) => a.empresaId === p.empresaId && sitioDeActivo(a) === origen && alcanzaElCombustible(a, p, origen, p.venceMs))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (origen === 'luna') {
    const n = naves.find((a) => a.pilotoId !== undefined);
    return n ? { activoId: n.id, pilotoId: n.pilotoId! } : null;
  }
  const ocupados = new Set(Object.values(mundo.activos).flatMap((a) => (a.pilotoId ? [a.pilotoId] : [])));
  const piloto = Object.values(mundo.personas)
    .filter((x) => x.empresaId === p.empresaId && x.puesto === 'Piloto' && !ocupados.has(x.id))
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  const nave = naves.find((a) => a.pilotoId === undefined);
  return nave && piloto ? { activoId: nave.id, pilotoId: piloto.id } : null;
}

const quien = (p: Persona) => ({ personaId: p.id, nombre: p.nombre });

/**
 * El recordatorio de un pedido abierto: el motor no decide quién lo mira. Lo que hace es dejar el hecho en el reloj del mundo
 * (que va a la bandeja de eventos, y le llega a quien le importa por su puesto) y volver a agendarlo mientras el pedido siga
 * abierto y vigente. En la primera sesión (inducción) no recuerda nada.
 */
export const manejadorRevisionDePedido: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const pedido = pedidosDe(mundo)[pedidoId];
  if (!pedido || pedido.estado !== 'abierto' || pedido.venceMs <= evento.en || mundo.fase === 'induccion') return { mundo, azar };
  const otra = evento.en + REINTENTO_DE_PEDIDO_MS;
  const nuevos: NuevoEvento[] = otra < pedido.venceMs ? [{ en: otra, tipo: REVISION_DE_PEDIDO, datos: { pedidoId } }] : [];
  return { mundo, azar, nuevos };
};

/** Un miembro de la empresa, activo y que no es un candidato: el único requisito que pone el motor para que alguien actúe en nombre de la empresa. */
export const puedeActuarEn = (mundo: DatosMundo, personaId: string, empresaId: string): boolean => {
  const p = mundo.personas[personaId];
  return !!p && p.empresaId === empresaId && !p.candidatura;
};

/** ¿Con qué nave y piloto se cumpliría hoy este pedido? (para armar el catálogo del gerente). */
export const conQueCumplirElPedido = (mundo: DatosMundo, pedidoId: string): { readonly activoId: string; readonly pilotoId: string } | null => {
  const p = pedidosDe(mundo)[pedidoId];
  return p ? conQueCumplirlo(mundo, p) : null;
};

export interface DecisionDelGerente {
  readonly decision: 'aceptar' | 'consultar';
  /** Lo que le dice al dueño si consulta, con sus palabras. */
  readonly texto?: string;
  /** Otros pedidos abiertos que van en el mismo vuelo (mismo origen y destino, y que entren en la bodega). */
  readonly tambien?: readonly string[];
}

export interface ResultadoDeDecision {
  readonly nucleo: Nucleo;
  readonly salidas: readonly Salida[];
  readonly aplicada: boolean;
  readonly motivo?: string;
}

/**
 * Aplica lo que decidió un miembro despertado. El motor valida: el pedido tiene que seguir abierto y vigente, el miembro ser
 * de esa empresa (qué miembro lo atiende lo deciden ellos, no el motor), y (si acepta) tiene que haber con qué cumplirlo. Si algo no cierra, no cambia nada salvo volver a
 * agendar la revisión del pedido. (La IA propone; el motor dispone.)
 */
export function aplicarDecisionDelGerente(nucleo: Nucleo, pedidoId: string, personaId: string, d: DecisionDelGerente, ahoraMs: number, criterios: Criterios = {}): ResultadoDeDecision {
  const pedido = pedidosDe(nucleo.mundo)[pedidoId];
  const gerente = nucleo.mundo.personas[personaId];
  const rechazar = (motivo: string): ResultadoDeDecision => {
    const yaVuelve = nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO && (e.datos as { pedidoId?: string } | undefined)?.pedidoId === pedidoId);
    const vuelve = pedido && !yaVuelve && pedido.venceMs > ahoraMs + REINTENTO_DE_PEDIDO_MS ? agendar(nucleo, [{ en: ahoraMs + REINTENTO_DE_PEDIDO_MS, tipo: REVISION_DE_PEDIDO, datos: { pedidoId } }]) : nucleo;
    return { nucleo: vuelve, salidas: [], aplicada: false, motivo };
  };
  if (!pedido || pedido.estado !== 'abierto' || pedido.venceMs <= ahoraMs) return { nucleo, salidas: [], aplicada: false, motivo: 'El pedido ya no está abierto.' };
  if (!gerente || !puedeActuarEn(nucleo.mundo, personaId, pedido.empresaId)) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no es de la empresa de este pedido.' };
  const sinEspera: Pedido = { ...pedido };
  if (d.decision === 'consultar') {
    const mundo: DatosMundo = { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: { ...sinEspera, consultadoA: gerente.id } } };
    return { nucleo: { ...nucleo, mundo }, aplicada: true, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), motivo: 'pedido', pedidoId, prioridad: 'decision', ...(d.texto ? { texto: d.texto } : {}) } }] };
  }
  const con = conQueCumplirlo(nucleo.mundo, pedido);
  if (!con) return rechazar('No hay con qué cumplir el pedido.');
  try {
    const liberado: Nucleo = { ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: sinEspera } } };
    const r = aceptarPedido(liberado, pedido.empresaId, pedidoId, con.activoId, con.pilotoId, ahoraMs, d.tambien ?? []);
    const pedidos = r.nucleo.mundo.pedidos ?? {};
    const conDecisor: DatosMundo = { ...r.nucleo.mundo, pedidos: { ...pedidos, ...Object.fromEntries([pedidoId, ...(d.tambien ?? [])].filter((id) => pedidos[id]).map((id) => [id, { ...pedidos[id]!, decididoPor: gerente.id }])) } };
    return {
      nucleo: { ...r.nucleo, mundo: verificarAceptacion(conDecisor, gerente.id, pedido, ahoraMs, criterios) }, // red de seguridad: no se saltó una instrucción del dueño
      aplicada: true,
      salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), que: 'acepto-pedido', pedidoId, activoId: con.activoId, prioridad: 'informativo' } }],
    };
  } catch (e) {
    if (e instanceof PedidoInvalido) return rechazar(e.message);
    throw e;
  }
}

/**
 * Una nave terminó de descargar en la Luna y no tiene carga para traer. El motor no decide quién se ocupa: el reloj del
 * mundo lleva el hecho a la bandeja de eventos y vuelve a recordarlo cada tanto. Si nadie decide en `REGRESO_MS` desde que
 * está esperando, vuelve vacía a la Tierra (que "esperar" renueva el plazo).
 */
export const manejadorDecisionDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId, desdeMs } = evento.datos as { activoId: string; desdeMs: number };
  const nave = mundo.activos[activoId];
  if (!nave || nave.estado !== 'en-luna') return { mundo, azar }; // ya salió con una carga o ya volvió
  if (evento.en - desdeMs >= REGRESO_MS) return { mundo, azar, nuevos: [{ en: evento.en, tipo: REGRESO_DE_NAVE, datos: { activoId, decididoEn: evento.en } }] };
  return { mundo, azar, nuevos: [{ en: evento.en + REVISION_DE_NAVE_MS, tipo: DECISION_DE_NAVE, datos: { activoId, desdeMs } }] };
};

export interface NaveEsperandoDecision {
  readonly activoId: string;
  /** Desde cuándo está esperando en la Luna (ms), si se sabe. */
  readonly desdeMs?: number;
}

/** Las naves de la empresa que esperan en la Luna que alguien decida qué hacer con ellas (sin tocar nada). */
export function navesEsperandoDecision(nucleo: Nucleo, empresaId: string): readonly NaveEsperandoDecision[] {
  return Object.values(nucleo.mundo.activos)
    .filter((a) => a.empresaId === empresaId && a.estado === 'en-luna')
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => {
      const ev = nucleo.agenda.find((e) => e.tipo === DECISION_DE_NAVE && (e.datos as { activoId?: string } | undefined)?.activoId === a.id);
      const desdeMs = (ev?.datos as { desdeMs?: number } | undefined)?.desdeMs;
      return { activoId: a.id, ...(desdeMs !== undefined ? { desdeMs } : {}) };
    });
}

export interface DecisionDeNave {
  readonly decision: 'esperar' | 'volver' | 'consultar';
  /** Lo que le dice al dueño si consulta, con sus palabras. */
  readonly texto?: string;
}

/**
 * Aplica lo que decidió un miembro despertado sobre una nave que espera en la Luna. El motor valida que la nave siga
 * esperando y que el miembro sea de su empresa. Esperar renueva el plazo (el recordatorio sigue); volver la manda vacía a la
 * Tierra; consultar le pregunta al dueño, una vez, y la nave sigue esperando mientras tanto.
 */
export function aplicarDecisionDeNave(nucleo: Nucleo, activoId: string, personaId: string, d: DecisionDeNave, ahoraMs: number): ResultadoDeDecision {
  const nave = nucleo.mundo.activos[activoId];
  const miembro = nucleo.mundo.personas[personaId];
  if (!nave || nave.estado !== 'en-luna') return { nucleo, salidas: [], aplicada: false, motivo: 'La nave ya no está esperando en la Luna.' };
  if (!miembro || !puedeActuarEn(nucleo.mundo, personaId, nave.empresaId)) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no es de la empresa de esta nave.' };
  if (nucleo.agenda.some((e) => e.tipo === REGRESO_DE_NAVE && (e.datos as { activoId?: string; decididoEn?: number } | undefined)?.activoId === activoId && (e.datos as { decididoEn?: number }).decididoEn !== undefined)) return { nucleo, salidas: [], aplicada: false, motivo: 'Ya se decidió que esa nave vuelva.' };
  if (d.decision === 'esperar') {
    const agenda = nucleo.agenda.map((e) => (e.tipo === DECISION_DE_NAVE && (e.datos as { activoId?: string } | undefined)?.activoId === activoId ? { ...e, datos: { ...(e.datos as object), desdeMs: ahoraMs } } : e));
    return { nucleo: { ...nucleo, agenda }, salidas: [], aplicada: true };
  }
  if (d.decision === 'consultar') {
    return { nucleo, aplicada: true, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: nave.empresaId, ...quien(miembro), motivo: 'nave', activoId, prioridad: 'decision', ...(d.texto ? { texto: d.texto } : {}) } }] };
  }
  // El motor solo cumple lo físicamente posible: si no le alcanza el combustible para volver, no se acepta (y se dice cuánto falta).
  const falta = faltanteParaVolver(nave, ahoraMs);
  if (falta) return { nucleo, salidas: [], aplicada: false, motivo: falta.texto };
  const agenda = nucleo.agenda.filter((e) => !(e.tipo === DECISION_DE_NAVE && (e.datos as { activoId?: string } | undefined)?.activoId === activoId));
  const vuelve = agendar({ ...nucleo, agenda }, [{ en: ahoraMs + REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: { activoId, decididoEn: ahoraMs } }]);
  return { nucleo: vuelve, aplicada: true, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId: nave.empresaId, ...quien(miembro), que: 'mando-de-vuelta-la-nave', activoId, prioridad: 'informativo' } }] };
}

/**
 * Agenda el primer parte de la empresa si tiene gerente, todavía no hay uno agendado ni esperando, y es la primera vez.
 * Sin que la persona haya pedido otra cosa, es uno por día (el valor de partida; la persona lo cambia al pedir cuándo
 * volver). (Lo llama `asegurarAgenda`, así que es idempotente.)
 */
export function eventoDeParteInicial(nucleo: Nucleo, empresaId: string): NuevoEvento | null {
  const g = gerenteDe(nucleo.mundo, empresaId);
  if (!g || nucleo.mundo.fase === 'induccion') return null;
  if (nucleo.mundo.despertadores?.[g.id]) return null; // ya le llegó la hora: falta que lo escriba
  if (nucleo.agenda.some((x) => x.tipo === PARTE_DEL_MIEMBRO && (x.datos as { empresaId?: string } | undefined)?.empresaId === empresaId)) return null;
  return { en: nucleo.avanzadoHasta + PARTE_POR_DEFECTO_HORAS * HORA, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId, personaId: g.id, desdeMs: nucleo.avanzadoHasta } };
}

/** A la hora del parte el motor no escribe nada: deja anotado que el miembro tiene que ser despertado. */
export const manejadorParteDelMiembro: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { empresaId, personaId, desdeMs, nota, tambien } = evento.datos as { empresaId: string; personaId: string; desdeMs: number; nota?: string; tambien?: readonly TareaSumada[] };
  const g = mundo.personas[personaId];
  if (!g || g.empresaId !== empresaId || !mundo.empresas[empresaId]) return { mundo, azar }; // cualquier miembro puede pedir que lo despierten; si ya no es de la empresa, no hay a quién despertar
  return { mundo: { ...mundo, despertadores: { ...(mundo.despertadores ?? {}), [personaId]: { empresaId, desdeMs, hastaMs: evento.en, ...(nota ? { nota } : {}), ...(tambien?.length ? { tambien } : {}) } } }, azar };
};

export interface DespertadorDeMiembro {
  readonly personaId: string;
  readonly empresaId: string;
  readonly desdeMs: number;
  readonly hastaMs: number;
  readonly nota?: string;
  readonly tambien?: readonly TareaSumada[];
}

/** Los miembros a los que les llegó la hora de mandar su parte y todavía no lo escribieron. */
export function despertadoresPendientes(nucleo: Nucleo): readonly DespertadorDeMiembro[] {
  return Object.entries(nucleo.mundo.despertadores ?? {})
    .filter(([id, d]) => nucleo.mundo.personas[id]?.empresaId === d.empresaId)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([personaId, d]) => ({ personaId, ...d }));
}

/** Lo que pasó en la empresa en el período, en hechos, para que el miembro escriba su parte con sus palabras. */
export function hechosParaElParte(nucleo: Nucleo, empresaId: string, desdeMs: number, hastaMs: number): string {
  const pedidos = Object.values(pedidosDe(nucleo.mundo)).filter((p) => p.empresaId === empresaId);
  const entregados = pedidos.filter((p) => p.estado === 'entregado' && (p.llegadaMs ?? 0) > desdeMs && (p.llegadaMs ?? 0) <= hastaMs);
  const enCurso = pedidos.filter((p) => p.estado === 'en-curso');
  const abiertos = pedidos.filter((p) => p.estado === 'abierto' && p.venceMs > hastaMs).length;
  const enLaLuna = Object.values(nucleo.mundo.activos).filter((a) => a.empresaId === empresaId && a.estado === 'en-luna').length;
  const cobrado = entregados.reduce((t, p) => t + p.pago, 0);
  return [
    `Desde el último parte: ${entregados.length} pedidos entregados y ${cobrado} créditos cobrados.`,
    `Ahora hay ${enCurso.length} pedidos en viaje${enCurso.length ? ` (${enCurso.slice(0, 5).map((p) => `${p.carga} de ${p.cliente}`).join('; ')})` : ''}, ${abiertos} pedidos abiertos por decidir y ${enLaLuna} naves esperando en la Luna.`,
  ].join(' ');
}

export interface ParteEscrito {
  /** El parte, con las palabras del miembro. */
  readonly texto?: string;
  /** Cuándo pide que lo vuelvan a despertar (ms). */
  readonly proximoEnMs?: number;
  /** Hizo algo más al despertarse (por ejemplo aceptó un pedido): el despertador se da por atendido aunque no escriba. */
  readonly hizoAlgo?: boolean;
  /** Se lo despertó y no tenía nada que hacer ni que decir: el despertador se da por atendido (no se reintenta). */
  readonly sinNada?: boolean;
}

/**
 * Aplica el parte que escribió el miembro despertado: lo manda como novedad informativa y agenda el próximo parte para
 * cuando él pidió. Si no pidió fecha, `asegurarAgenda` vuelve a agendar el de partida (uno por día).
 */
export function aplicarParteDelMiembro(nucleo: Nucleo, personaId: string, parte: ParteEscrito, ahoraMs: number): ResultadoDeDecision {
  const pendiente = nucleo.mundo.despertadores?.[personaId];
  const persona = nucleo.mundo.personas[personaId];
  if (!pendiente || !persona || persona.empresaId !== pendiente.empresaId) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no tenía un parte pendiente.' };
  if (!parte.texto && parte.proximoEnMs === undefined && !parte.hizoAlgo && !parte.sinNada) return { nucleo, salidas: [], aplicada: false, motivo: 'No escribió el parte ni pidió cuándo volver.' };
  const { [personaId]: _hecho, ...resto } = nucleo.mundo.despertadores ?? {};
  void _hecho;
  const mundo: DatosMundo = { ...nucleo.mundo, despertadores: resto };
  const conEstado: Nucleo = { ...nucleo, mundo };
  // El calendario decide si acepta el despertador que el miembro pide (topes de pendientes, separación y adelanto).
  const nuevo = parte.proximoEnMs !== undefined ? agendarDespertadorPropio(conEstado, personaId, pendiente.empresaId, parte.proximoEnMs, ahoraMs) : undefined;
  return {
    nucleo: nuevo ? nuevo.nucleo : conEstado,
    aplicada: true,
    salidas: parte.texto ? [{ tipo: 'parte-de-miembro', datos: { empresaId: pendiente.empresaId, ...quien(persona), desdeMs: pendiente.desdeMs, hastaMs: pendiente.hastaMs, texto: parte.texto, prioridad: 'informativo' } }] : [],
  };
}

/**
 * Un miembro le dice algo a su jefe o jefa por su propia iniciativa (lo escribió al despertarse por algo de su bandeja):
 * un comentario (`parte-de-miembro`, informativo) o una pregunta (`consulta-de-miembro`, que pide una decisión). El motor
 * solo verifica que sea de esa empresa; el texto es de él.
 */
export function aplicarMensajeDeMiembro(nucleo: Nucleo, personaId: string, m: { readonly texto: string; readonly esPregunta: boolean }, ahoraMs: number): ResultadoDeDecision {
  const persona = nucleo.mundo.personas[personaId];
  const texto = m.texto.trim();
  if (!persona || !texto) return { nucleo, salidas: [], aplicada: false, motivo: 'No hay quién ni qué decir.' };
  const datos = { empresaId: persona.empresaId, ...quien(persona), texto };
  return m.esPregunta
    ? { nucleo, aplicada: true, salidas: [{ tipo: 'consulta-de-miembro', datos: { ...datos, motivo: 'libre', prioridad: 'decision' } }] }
    : { nucleo, aplicada: true, salidas: [{ tipo: 'parte-de-miembro', datos: { ...datos, desdeMs: ahoraMs, hastaMs: ahoraMs, prioridad: 'informativo' } }] };
}

/**
 * Un miembro despertado (por su bandeja o por su propio despertador) propone aceptar un pedido abierto. El motor valida que
 * sea de la empresa del pedido, que el pedido siga abierto y vigente y que haya con qué cumplirlo. Cuál miembro lo hace lo
 * decide él mismo (según su puesto y personalidad) o, si duda de su alcance, se lo consulta al dueño.
 */
export function aceptarPedidoDespierto(nucleo: Nucleo, pedidoId: string, personaId: string, ahoraMs: number, criterios: Criterios = {}, tambien: readonly string[] = []): ResultadoDeDecision {
  return aplicarDecisionDelGerente(nucleo, pedidoId, personaId, { decision: 'aceptar', ...(tambien.length ? { tambien } : {}) }, ahoraMs, criterios);
}

/** Los pedidos abiertos y vigentes que hoy se podrían cumplir (nave y piloto libres): lo que el miembro despertado puede mirar. */
export function pedidosCumplibles(nucleo: Nucleo, empresaId: string, ahoraMs: number): readonly Pedido[] {
  return Object.values(pedidosDe(nucleo.mundo))
    .filter((p) => p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs && conQueCumplirlo(nucleo.mundo, p) !== null)
    .sort((a, b) => a.id.localeCompare(b.id));
}
