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
import { quienAtiende } from './suscripciones.js';
import { type Criterios, PARTE_POR_DEFECTO_HORAS, REVISION_DE_NAVE_MS, esGerenteDeOperaciones, gerenteDe } from './gerencia.js';
import type { DatosMundo, Nucleo, Pedido, Persona } from './nucleo.js';
import { DECISION_DE_NAVE, REGRESO_DE_NAVE, REGRESO_MS, REVISION_DE_PEDIDO, PedidoInvalido, aceptarPedido, origenDe, pedidosDe } from './pedidos.js';
import { sitioDeActivo } from './rutas.js';

const HORA = 3_600_000;
/** Si todavía no puede cumplir un pedido, lo vuelve a mirar cada tanto (propuesta). */
export const REINTENTO_DE_PEDIDO_MS = 6 * HORA;

/** Una nave libre en el origen del pedido y el piloto que la lleva (el que ya está a bordo, o uno libre si sale de la Tierra). */
function conQueCumplirlo(mundo: DatosMundo, p: Pedido): { readonly activoId: string; readonly pilotoId: string } | null {
  const origen = origenDe(p);
  const naves = Object.values(mundo.activos)
    .filter((a) => a.empresaId === p.empresaId && sitioDeActivo(a) === origen)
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

export const manejadorRevisionDePedido: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId } = evento.datos as { pedidoId: string };
  const pedido = pedidosDe(mundo)[pedidoId];
  if (!pedido || pedido.estado !== 'abierto' || pedido.venceMs <= evento.en) return { mundo, azar };
  const gerente = quienAtiende(mundo, pedido.empresaId, 'pedidos');
  if (!gerente || mundo.fase === 'induccion') return { mundo, azar }; // sin gerente decide el dueño; en la primera sesión, también
  const con = conQueCumplirlo(mundo, pedido);
  if (!con) {
    const otra = evento.en + REINTENTO_DE_PEDIDO_MS;
    const nuevos: NuevoEvento[] = otra < pedido.venceMs ? [{ en: otra, tipo: REVISION_DE_PEDIDO, datos: { pedidoId } }] : [];
    return { mundo, azar, nuevos };
  }
  // Puede cumplirlo: el gerente se despierta y decide como persona (su personalidad, su memoria y lo que el dueño le dijo).
  // La decisión llega de afuera (`aplicarDecisionDelGerente`); si no llega, se vuelve a mirar más tarde.
  const pedidos = pedidosDe(mundo);
  const otra = evento.en + REINTENTO_DE_PEDIDO_MS;
  const nuevos: NuevoEvento[] = otra < pedido.venceMs ? [{ en: otra, tipo: REVISION_DE_PEDIDO, datos: { pedidoId } }] : [];
  return { mundo: { ...mundo, pedidos: { ...pedidos, [pedidoId]: { ...pedido, esperandoA: gerente.id } } }, azar, nuevos };
};

/** Los pedidos que esperan la decisión de un gerente despertado, con quién tiene que decidir y con qué cuenta (sin tocar nada). */
export function pedidosEsperandoAlGerente(nucleo: Nucleo, ahoraMs: number): readonly { readonly pedidoId: string; readonly personaId: string }[] {
  return Object.values(pedidosDe(nucleo.mundo))
    .filter((p) => p.estado === 'abierto' && p.esperandoA !== undefined && p.venceMs > ahoraMs && conQueCumplirlo(nucleo.mundo, p) !== null)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => ({ pedidoId: p.id, personaId: p.esperandoA! }));
}

/** ¿Con qué nave y piloto se cumpliría hoy este pedido? (para armar el catálogo del gerente). */
export const conQueCumplirElPedido = (mundo: DatosMundo, pedidoId: string): { readonly activoId: string; readonly pilotoId: string } | null => {
  const p = pedidosDe(mundo)[pedidoId];
  return p ? conQueCumplirlo(mundo, p) : null;
};

export interface DecisionDelGerente {
  readonly decision: 'aceptar' | 'consultar';
  /** Lo que le dice al dueño si consulta, con sus palabras. */
  readonly texto?: string;
}

export interface ResultadoDeDecision {
  readonly nucleo: Nucleo;
  readonly salidas: readonly Salida[];
  readonly aplicada: boolean;
  readonly motivo?: string;
}

/**
 * Aplica lo que decidió el gerente despertado. El motor valida: el pedido tiene que seguir abierto y vigente, esperando
 * a ese gerente, y (si acepta) tiene que haber con qué cumplirlo. Si algo no cierra, no cambia nada salvo volver a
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
  if (!gerente || pedido.esperandoA !== personaId) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no es quien tiene que decidir este pedido.' };
  const sinEspera: Pedido = { ...pedido };
  delete (sinEspera as { esperandoA?: string }).esperandoA;
  if (d.decision === 'consultar') {
    const mundo: DatosMundo = { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: { ...sinEspera, consultadoA: gerente.id } } };
    return { nucleo: { ...nucleo, mundo }, aplicada: true, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), motivo: 'pedido', pedidoId, prioridad: 'decision', ...(d.texto ? { texto: d.texto } : {}) } }] };
  }
  const con = conQueCumplirlo(nucleo.mundo, pedido);
  if (!con) return rechazar('No hay con qué cumplir el pedido.');
  try {
    const liberado: Nucleo = { ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: sinEspera } } };
    const r = aceptarPedido(liberado, pedido.empresaId, pedidoId, con.activoId, con.pilotoId, ahoraMs);
    const pedidos = r.nucleo.mundo.pedidos ?? {};
    const conDecisor: DatosMundo = { ...r.nucleo.mundo, pedidos: { ...pedidos, [pedidoId]: { ...pedidos[pedidoId]!, decididoPor: gerente.id } } };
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

export const manejadorDecisionDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId, desdeMs } = evento.datos as { activoId: string; desdeMs: number };
  const nave = mundo.activos[activoId];
  if (!nave || nave.estado !== 'en-luna') return { mundo, azar }; // ya salió con una carga o ya volvió
  const gerente = quienAtiende(mundo, nave.empresaId, 'naves');
  if (!gerente) {
    // (provisorio) sin gerente nadie decide: vuelve apenas descarga
    return { mundo, azar, nuevos: [{ en: evento.en + REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: { activoId, decididoEn: evento.en } }] };
  }
  // El gerente se despierta a decidir qué hacer con la nave (esperar carga, mandarla vacía o consultar). La decisión llega de
  // afuera (`aplicarDecisionDeNave`); mientras tanto la nave espera, y se lo vuelve a despertar cada tanto.
  return {
    mundo: { ...mundo, activos: { ...mundo.activos, [activoId]: { ...nave, esperandoA: gerente.id } } },
    azar,
    nuevos: [{ en: evento.en + REVISION_DE_NAVE_MS, tipo: DECISION_DE_NAVE, datos: { activoId, desdeMs } }],
  };
};

export interface NaveEsperandoAlGerente {
  readonly activoId: string;
  readonly personaId: string;
  /** Desde cuándo está esperando en la Luna (ms), si se sabe. */
  readonly desdeMs?: number;
}

/** Las naves que esperan en la Luna la decisión de un gerente despertado (sin tocar nada). */
export function navesEsperandoAlGerente(nucleo: Nucleo): readonly NaveEsperandoAlGerente[] {
  return Object.values(nucleo.mundo.activos)
    .filter((a) => a.estado === 'en-luna' && a.esperandoA !== undefined)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => {
      const ev = nucleo.agenda.find((e) => e.tipo === DECISION_DE_NAVE && (e.datos as { activoId?: string } | undefined)?.activoId === a.id);
      const desdeMs = (ev?.datos as { desdeMs?: number } | undefined)?.desdeMs;
      return { activoId: a.id, personaId: a.esperandoA!, ...(desdeMs !== undefined ? { desdeMs } : {}) };
    });
}

export interface DecisionDeNave {
  readonly decision: 'esperar' | 'volver' | 'consultar';
  /** Lo que le dice al dueño si consulta, con sus palabras. */
  readonly texto?: string;
}

/**
 * Aplica lo que decidió el gerente despertado sobre una nave que espera en la Luna. El motor valida que la nave siga
 * esperando y que la decisión sea de quien esperaba. Esperar no cambia nada (ya hay otra revisión agendada); volver la
 * manda vacía a la Tierra; consultar le pregunta al dueño, una vez, y la nave sigue esperando mientras tanto.
 */
export function aplicarDecisionDeNave(nucleo: Nucleo, activoId: string, personaId: string, d: DecisionDeNave, ahoraMs: number): ResultadoDeDecision {
  const nave = nucleo.mundo.activos[activoId];
  const gerente = nucleo.mundo.personas[personaId];
  if (!nave || nave.estado !== 'en-luna') return { nucleo, salidas: [], aplicada: false, motivo: 'La nave ya no está esperando en la Luna.' };
  if (!gerente || nave.esperandoA !== personaId) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no es quien tiene que decidir sobre esta nave.' };
  const { esperandoA: _espera, ...sinEspera } = nave;
  void _espera;
  const conNave = (n: Nucleo): Nucleo => ({ ...n, mundo: { ...n.mundo, activos: { ...n.mundo.activos, [activoId]: sinEspera } } });
  if (d.decision === 'esperar') return { nucleo: conNave(nucleo), salidas: [], aplicada: true };
  if (d.decision === 'consultar') {
    return { nucleo: conNave(nucleo), aplicada: true, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: nave.empresaId, ...quien(gerente), motivo: 'nave', activoId, prioridad: 'decision', ...(d.texto ? { texto: d.texto } : {}) } }] };
  }
  const agenda = nucleo.agenda.filter((e) => !(e.tipo === DECISION_DE_NAVE && (e.datos as { activoId?: string } | undefined)?.activoId === activoId));
  const vuelve = agendar({ ...conNave(nucleo), agenda }, [{ en: ahoraMs + REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: { activoId, decididoEn: ahoraMs } }]);
  return { nucleo: vuelve, aplicada: true, salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId: nave.empresaId, ...quien(gerente), que: 'mando-de-vuelta-la-nave', activoId, prioridad: 'informativo' } }] };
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
  const { empresaId, personaId, desdeMs, nota } = evento.datos as { empresaId: string; personaId: string; desdeMs: number; nota?: string };
  const g = mundo.personas[personaId];
  if (!g || g.empresaId !== empresaId || !esGerenteDeOperaciones(g) || !mundo.empresas[empresaId]) return { mundo, azar }; // si cambió el gerente, `asegurarAgenda` agenda el del nuevo
  return { mundo: { ...mundo, despertadores: { ...(mundo.despertadores ?? {}), [personaId]: { empresaId, desdeMs, hastaMs: evento.en, ...(nota ? { nota } : {}) } } }, azar };
};

export interface DespertadorDeMiembro {
  readonly personaId: string;
  readonly empresaId: string;
  readonly desdeMs: number;
  readonly hastaMs: number;
  readonly nota?: string;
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
}

/**
 * Aplica el parte que escribió el miembro despertado: lo manda como novedad informativa y agenda el próximo parte para
 * cuando él pidió. Si no pidió fecha, `asegurarAgenda` vuelve a agendar el de partida (uno por día).
 */
export function aplicarParteDelMiembro(nucleo: Nucleo, personaId: string, parte: ParteEscrito, ahoraMs: number): ResultadoDeDecision {
  const pendiente = nucleo.mundo.despertadores?.[personaId];
  const persona = nucleo.mundo.personas[personaId];
  if (!pendiente || !persona || persona.empresaId !== pendiente.empresaId) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no tenía un parte pendiente.' };
  if (!parte.texto && parte.proximoEnMs === undefined && !parte.hizoAlgo) return { nucleo, salidas: [], aplicada: false, motivo: 'No escribió el parte ni pidió cuándo volver.' };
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
 * El miembro despertado por su propio despertador propone aceptar un pedido abierto. El motor valida: tiene que ser quien
 * atiende los pedidos, el pedido tiene que seguir abierto y vigente y tiene que haber con qué cumplirlo. Los pedidos no
 * se le ofrecen a nadie: él se acordó (se puso el despertador) y los mira cuando le toca.
 */
export function aceptarPedidoDespierto(nucleo: Nucleo, pedidoId: string, personaId: string, ahoraMs: number, criterios: Criterios = {}): ResultadoDeDecision {
  const pedido = pedidosDe(nucleo.mundo)[pedidoId];
  if (!pedido || pedido.estado !== 'abierto' || pedido.venceMs <= ahoraMs) return { nucleo, salidas: [], aplicada: false, motivo: 'El pedido ya no está abierto.' };
  if (quienAtiende(nucleo.mundo, pedido.empresaId, 'pedidos')?.id !== personaId) return { nucleo, salidas: [], aplicada: false, motivo: 'Ese miembro no atiende los pedidos.' };
  const marcado: Nucleo = { ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [pedidoId]: { ...pedido, esperandoA: personaId } } } };
  return aplicarDecisionDelGerente(marcado, pedidoId, personaId, { decision: 'aceptar' }, ahoraMs, criterios);
}

/** Los pedidos abiertos y vigentes que hoy se podrían cumplir (nave y piloto libres): lo que el miembro despertado puede mirar. */
export function pedidosCumplibles(nucleo: Nucleo, empresaId: string, ahoraMs: number): readonly Pedido[] {
  return Object.values(pedidosDe(nucleo.mundo))
    .filter((p) => p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs && conQueCumplirlo(nucleo.mundo, p) !== null)
    .sort((a, b) => a.id.localeCompare(b.id));
}
