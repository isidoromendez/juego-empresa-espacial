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
import { verificarAceptacion } from './errores.js';
import { type Manejador, type NuevoEvento, type Salida } from './agenda.js';
import { PARTE_POR_DEFECTO_HORAS, REVISION_DE_NAVE_MS, costumbresDe, criteriosDe, criteriosParaPedido, decidirSobrePedido, deberiaConsultar, esGerenteDeOperaciones, gerenteDe, pacienciaConLaNaveMs } from './gerencia.js';
import { memoriaDe } from '@light-delay/personas';
import type { DatosMundo, Nucleo, Pedido, Persona } from './nucleo.js';
import { DECISION_DE_NAVE, REGRESO_DE_NAVE, REGRESO_MS, REVISION_DE_PEDIDO, PedidoInvalido, iniciarViaje, origenDe, pedidosDe } from './pedidos.js';
import { RELACION_INICIAL } from '@light-delay/personas';
import { sitioDeActivo } from './rutas.js';

const HORA = 3_600_000;
/** Si todavía no puede cumplir un pedido, lo vuelve a mirar cada tanto (propuesta). */
export const REINTENTO_DE_PEDIDO_MS = 6 * HORA;

const relacionCon = (p: Persona, empresaId: string) => p.relaciones[empresaId] ?? RELACION_INICIAL;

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
  const gerente = gerenteDe(mundo, pedido.empresaId);
  if (!gerente || mundo.fase === 'induccion') return { mundo, azar }; // sin gerente decide el dueño; en la primera sesión, también
  const con = conQueCumplirlo(mundo, pedido);
  if (!con) {
    const otra = evento.en + REINTENTO_DE_PEDIDO_MS;
    const nuevos: NuevoEvento[] = otra < pedido.venceMs ? [{ en: otra, tipo: REVISION_DE_PEDIDO, datos: { pedidoId } }] : [];
    return { mundo, azar, nuevos };
  }
  const { criterios, prioridad } = criteriosParaPedido(memoriaDe(mundo, gerente.id), { cliente: pedido.clienteId, ruta: `${origenDe(pedido)}-${pedido.destino}`, pago: pedido.pago }, evento.en);
  const d = decidirSobrePedido(gerente, relacionCon(gerente, pedido.empresaId), criterios, pedido.pago, azar);
  if (d.decision === 'consultar') {
    const pedidos = pedidosDe(mundo);
    const consultado: DatosMundo = { ...mundo, pedidos: { ...pedidos, [pedidoId]: { ...pedido, consultadoA: gerente.id } } }; // si vence sin respuesta, la duda es de quien consultó
    return { mundo: consultado, azar: d.azar, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), motivo: 'pedido', pedidoId, prioridad: prioridad ?? 'decision' } }] };
  }
  try {
    const r = iniciarViaje(mundo, d.azar, pedido.empresaId, pedidoId, con.activoId, con.pilotoId, evento.en);
    const salidas: Salida[] = [{ tipo: 'resolvio-un-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), que: 'acepto-pedido', pedidoId, activoId: con.activoId, prioridad: 'informativo' } }];
    const pedidos = r.mundo.pedidos ?? {};
    const conDecisor: DatosMundo = { ...r.mundo, pedidos: { ...pedidos, [pedidoId]: { ...pedidos[pedidoId]!, decididoPor: gerente.id } } }; // de ahí sale a quién se le anota el resultado
    return { mundo: verificarAceptacion(conDecisor, gerente.id, pedido, evento.en), azar: r.azar, nuevos: [...r.nuevos], salidas }; // red de seguridad: no se saltó una instrucción del dueño
  } catch (e) {
    if (e instanceof PedidoInvalido) return { mundo, azar: d.azar }; // no se pudo: queda abierto para el dueño
    throw e;
  }
};

export const manejadorDecisionDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId, desdeMs, consultado } = evento.datos as { activoId: string; desdeMs: number; consultado?: boolean };
  const nave = mundo.activos[activoId];
  if (!nave || nave.estado !== 'en-luna') return { mundo, azar }; // ya salió con una carga o ya volvió
  const gerente = gerenteDe(mundo, nave.empresaId);
  const volver = (): ReturnType<Manejador<DatosMundo>> => ({
    mundo,
    azar,
    nuevos: [{ en: evento.en + REGRESO_MS, tipo: REGRESO_DE_NAVE, datos: { activoId, decididoEn: evento.en } }],
    salidas: gerente ? [{ tipo: 'resolvio-un-miembro', datos: { empresaId: nave.empresaId, ...quien(gerente), que: 'mando-de-vuelta-la-nave', activoId, prioridad: 'informativo' } }] : [],
  });
  if (!gerente) return volver(); // (provisorio) sin gerente nadie decide: vuelve apenas descarga
  const relacion = relacionCon(gerente, nave.empresaId);
  const criterios = criteriosDe(memoriaDe(mundo, gerente.id), evento.en);
  const proxima = (marca: boolean): NuevoEvento => ({ en: evento.en + REVISION_DE_NAVE_MS, tipo: DECISION_DE_NAVE, datos: { activoId, desdeMs, ...(marca ? { consultado: true } : {}) } });
  if (evento.en - desdeMs >= pacienciaConLaNaveMs(gerente)) return volver();
  if (!consultado && deberiaConsultar(gerente, relacion, criterios)) {
    // Una sola vez por estadía: pregunta y mientras tanto sigue esperando por su cuenta.
    return { mundo, azar, nuevos: [proxima(true)], salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: nave.empresaId, ...quien(gerente), motivo: 'nave', activoId, prioridad: 'decision' } }] };
  }
  return { mundo, azar, nuevos: [proxima(consultado === true)] };
};

/** El gerente manda su parte: qué entregó, qué cobró y cómo está lo pendiente desde el parte anterior. */
export const PARTE_DEL_MIEMBRO = 'parte-del-miembro';

/**
 * Agenda el primer parte de la empresa si tiene gerente, todavía no hay uno agendado y su costumbre no es no mandar.
 * (Lo llama `asegurarAgenda`, así que es idempotente.)
 */
export function eventoDeParteInicial(nucleo: Nucleo, empresaId: string): NuevoEvento | null {
  const g = gerenteDe(nucleo.mundo, empresaId);
  if (!g || nucleo.mundo.fase === 'induccion') return null;
  if (nucleo.agenda.some((x) => x.tipo === PARTE_DEL_MIEMBRO && (x.datos as { empresaId?: string } | undefined)?.empresaId === empresaId)) return null;
  const cada = costumbresDe(memoriaDe(nucleo.mundo, g.id), nucleo.avanzadoHasta).parteCadaHoras ?? PARTE_POR_DEFECTO_HORAS;
  if (cada === 0) return null;
  return { en: nucleo.avanzadoHasta + cada * HORA, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId, personaId: g.id, desdeMs: nucleo.avanzadoHasta } };
}

export const manejadorParteDelMiembro: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { empresaId, personaId, desdeMs } = evento.datos as { empresaId: string; personaId: string; desdeMs: number };
  const g = mundo.personas[personaId];
  if (!g || g.empresaId !== empresaId || !esGerenteDeOperaciones(g) || !mundo.empresas[empresaId]) return { mundo, azar }; // si cambió el gerente, `asegurarAgenda` agenda el del nuevo
  const costumbres = costumbresDe(memoriaDe(mundo, g.id), evento.en);
  const cada = costumbres.parteCadaHoras ?? PARTE_POR_DEFECTO_HORAS;
  const largo = costumbres.largoDelParte ?? 'normal';
  const pedidos = Object.values(pedidosDe(mundo)).filter((p) => p.empresaId === empresaId);
  const entregados = pedidos.filter((p) => p.estado === 'entregado' && (p.llegadaMs ?? 0) > desdeMs && (p.llegadaMs ?? 0) <= evento.en);
  const datos = {
    empresaId,
    ...quien(g),
    desdeMs,
    hastaMs: evento.en,
    entregados: entregados.length,
    cobrado: entregados.reduce((t, p) => t + p.pago, 0),
    enCurso: pedidos.filter((p) => p.estado === 'en-curso').length,
    abiertos: pedidos.filter((p) => p.estado === 'abierto' && p.venceMs > evento.en).length,
    esperandoEnLaLuna: Object.values(mundo.activos).filter((a) => a.empresaId === empresaId && a.estado === 'en-luna').length,
    largo,
    ...(largo === 'completo' ? { detalleEnCurso: pedidos.filter((p) => p.estado === 'en-curso').slice(0, 5).map((p) => `${p.carga} de ${p.cliente}`) } : {}),
    prioridad: 'informativo',
  };
  const nuevos: NuevoEvento[] = cada > 0 ? [{ en: evento.en + cada * HORA, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId, personaId, desdeMs: evento.en } }] : [];
  return { mundo, azar, nuevos, salidas: [{ tipo: 'parte-de-miembro', datos }] };
};
