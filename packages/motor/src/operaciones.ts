/**
 * El gerente de operaciones decide (paso 2 del plan de los miembros). Dos momentos:
 * - `REVISION_DE_PEDIDO`: mira un pedido nuevo. Si puede cumplirlo (hay una nave libre en el origen y, desde
 *   la Tierra, un piloto libre) lo acepta o se lo consulta al dueño, según su personalidad y lo que el dueño
 *   le dejó dicho. Si todavía no puede, vuelve a mirar más tarde mientras el pedido siga vigente.
 * - `DECISION_DE_NAVE`: una nave quedó en la Luna terminando de descargar. Espera una carga de vuelta o la
 *   manda vacía, según cuánta paciencia tenga. Reemplaza al regreso fijo a las 84 horas.
 *
 * Lo que resuelve sale como `resolvio-un-miembro` (informativo); lo que consulta, como `consulta-de-miembro`
 * (decisión). Todavía falta que el jugador pueda ver los informativos (paso 3) y contestar las consultas
 * hablando con el miembro (paso 4); mientras tanto el dueño puede aceptar pedidos como siempre. El piloto
 * todavía no aporta las condiciones del espacio: no hay clima espacial en el motor. Todo propuesta.
 */
import { type Manejador, type NuevoEvento, type Salida } from './agenda.js';
import { REVISION_DE_NAVE_MS, criteriosDe, decidirSobrePedido, deberiaConsultar, gerenteDe, pacienciaConLaNaveMs } from './gerencia.js';
import { memoriaDe } from './memoria.js';
import type { DatosMundo, Pedido, Persona } from './nucleo.js';
import { DECISION_DE_NAVE, REGRESO_DE_NAVE, REGRESO_MS, REVISION_DE_PEDIDO, PedidoInvalido, iniciarViaje, origenDe, pedidosDe } from './pedidos.js';
import { RELACION_INICIAL } from './personas.js';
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
  const criterios = criteriosDe(memoriaDe(mundo, gerente.id), evento.en);
  const d = decidirSobrePedido(gerente, relacionCon(gerente, pedido.empresaId), criterios, pedido.pago, azar);
  if (d.decision === 'consultar') {
    return { mundo, azar: d.azar, salidas: [{ tipo: 'consulta-de-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), motivo: 'pedido', pedidoId, prioridad: 'decision' } }] };
  }
  try {
    const r = iniciarViaje(mundo, d.azar, pedido.empresaId, pedidoId, con.activoId, con.pilotoId, evento.en);
    const salidas: Salida[] = [{ tipo: 'resolvio-un-miembro', datos: { empresaId: pedido.empresaId, ...quien(gerente), que: 'acepto-pedido', pedidoId, activoId: con.activoId, prioridad: 'informativo' } }];
    return { mundo: r.mundo, azar: r.azar, nuevos: [...r.nuevos], salidas };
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
