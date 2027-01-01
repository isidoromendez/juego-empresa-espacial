/**
 * Reglas del mundo en marcha: qué pasa cuando el reloj avanza. Hoy, el pago
 * mensual de sueldos y alquileres de cada empresa con dueño. Cada evento lleva
 * el `empresaId` en `datos`. Todo puro: el instante hasta el cual avanzar entra por parámetro.
 */
import { type EventoAgendado, type Manejadores, type NuevoEvento, type Salida, agendar, avanzar, proximoEvento } from './agenda.js';
import {
  PAGO_ALQUILERES,
  PAGO_SUELDOS,
  type Movimiento,
  eventoPagoAlquileres,
  eventoPagoSueldos,
  necesitaRescate,
  pagarAlquileres,
  pagarSueldos,
} from './economia.js';
import { registrarMovimientos, tasaDelMundo } from './dinero.js';
import { AVISO_VENCE, CANDIDATO_SE_VA, CANDIDATURA, manejadorAvisoVence, manejadorCandidatoSeVa, manejadorCandidatura } from './contratacion.js';
import { REVISION_DE_NAVE, USO_DE_NAVE, avisarIncidentes, manejadorRevisionDeNave, manejadorUsoDeNave } from './averias.js';
import { DECISION_DE_NAVE, LLEGADA_DE_PEDIDO, PEDIDO_NUEVO, PEDIDO_VENCE, REGRESO_DE_NAVE, REVISION_DE_PEDIDO, manejadorLlegadaDePedido, manejadorPedidoNuevo, manejadorPedidoVence, manejadorRegresoDeNave, primerPedido } from './pedidos.js';
import { PARTE_DEL_MIEMBRO } from './calendario.js';
import { MENSAJE_A_CONTACTO, manejadorMensajeAContacto } from './contactos.js';
import { eventoDeParteInicial, manejadorDecisionDeNave, manejadorParteDelMiembro, manejadorRevisionDePedido } from './operaciones.js';
import type { DatosMundo, Nucleo } from './nucleo.js';

export interface DatosPago {
  readonly empresaId: string;
}

const conEmpresa = (e: NuevoEvento, empresaId: string): NuevoEvento => ({ ...e, datos: { empresaId } satisfies DatosPago });

function pagos(tipo: typeof PAGO_SUELDOS | typeof PAGO_ALQUILERES): Manejadores<DatosMundo>[string] {
  return ({ mundo, evento, azar }) => {
    const { empresaId } = evento.datos as DatosPago;
    const e = mundo.empresas[empresaId];
    if (!e) return { mundo, azar }; // la empresa ya no existe: el evento se descarta
    const r = tipo === PAGO_SUELDOS ? pagarSueldos(e.finanzas) : pagarAlquileres(e.finanzas, tasaDelMundo(mundo));
    const siguiente = tipo === PAGO_SUELDOS ? eventoPagoSueldos(evento.en, r.finanzas) : eventoPagoAlquileres(evento.en);
    const salidas: Salida[] = [{ tipo: 'movimientos', datos: { empresaId, enMs: evento.en, movimientos: r.movimientos } }];
    if (necesitaRescate(r.finanzas)) salidas.push({ tipo: 'caja-baja', datos: { empresaId, caja: r.finanzas.caja } });
    return {
      mundo: registrarMovimientos({ ...mundo, empresas: { ...mundo.empresas, [empresaId]: { ...e, finanzas: r.finanzas } } }, { empresaId, idBase: `${tipo}:${empresaId}:${evento.en}`, enMs: evento.en }, r.movimientos),
      azar,
      nuevos: [conEmpresa(siguiente, empresaId)],
      salidas,
    };
  };
}

export const MANEJADORES_DEL_MUNDO: Manejadores<DatosMundo> = {
  [PAGO_SUELDOS]: pagos(PAGO_SUELDOS),
  [PAGO_ALQUILERES]: pagos(PAGO_ALQUILERES),
  [CANDIDATURA]: manejadorCandidatura,
  [CANDIDATO_SE_VA]: manejadorCandidatoSeVa,
  [AVISO_VENCE]: manejadorAvisoVence,
  [USO_DE_NAVE]: manejadorUsoDeNave,
  [REVISION_DE_NAVE]: manejadorRevisionDeNave,
  [PEDIDO_NUEVO]: manejadorPedidoNuevo,
  [PEDIDO_VENCE]: manejadorPedidoVence,
  [LLEGADA_DE_PEDIDO]: manejadorLlegadaDePedido,
  [REGRESO_DE_NAVE]: manejadorRegresoDeNave,
  [REVISION_DE_PEDIDO]: manejadorRevisionDePedido,
  [DECISION_DE_NAVE]: manejadorDecisionDeNave,
  [PARTE_DEL_MIEMBRO]: manejadorParteDelMiembro,
  [MENSAJE_A_CONTACTO]: manejadorMensajeAContacto,
};

/**
 * Se asegura de que cada empresa con dueño tenga agendados sus pagos mensuales.
 * Idempotente: no agenda lo que ya está. Se usa al crear la partida y al abrir la sesión.
 */
export function asegurarAgenda(nucleo: Nucleo): Nucleo {
  const faltan: NuevoEvento[] = [];
  let azar = nucleo.azar;
  for (const e of Object.values(nucleo.mundo.empresas)) {
    if (e.duenoUid === null) continue;
    const tiene = (tipo: string) => nucleo.agenda.some((x) => x.tipo === tipo && (x.datos as DatosPago | undefined)?.empresaId === e.id);
    if (!tiene(PAGO_SUELDOS)) faltan.push(conEmpresa(eventoPagoSueldos(nucleo.avanzadoHasta, e.finanzas), e.id));
    if (!tiene(PAGO_ALQUILERES)) faltan.push(conEmpresa(eventoPagoAlquileres(nucleo.avanzadoHasta), e.id));
    if (!tiene(PEDIDO_NUEVO)) {
      const p = primerPedido(azar, nucleo.avanzadoHasta, e.id, nucleo.mundo.fase === 'induccion');
      azar = p.azar;
      faltan.push(p.evento);
    }
    const parte = eventoDeParteInicial(nucleo, e.id);
    if (parte) faltan.push(parte);
  }
  return faltan.length ? agendar({ ...nucleo, azar }, faltan) : nucleo;
}

/**
 * Instante del próximo evento del mundo, o `null` si no hay ninguno. Un despertador que ya venció y espera que su miembro lo
 * atienda cuenta como pendiente (con su hora de vencimiento): si no, el mundo salía de la lista del segundo plano apenas alguien
 * abría la app y movía el despertador a vencido, y nadie despertaba al miembro hasta el próximo evento de la agenda.
 */
export function proximoEventoDelMundo(nucleo: Nucleo): number | null {
  const vencidos = Object.values(nucleo.mundo.despertadores ?? {}).map((d) => d.hastaMs);
  const siguiente = proximoEvento(nucleo);
  const todos = [...vencidos, ...(siguiente === undefined ? [] : [siguiente])];
  return todos.length ? Math.min(...todos) : null;
}

export interface ResultadoAvanceMundo {
  readonly nucleo: Nucleo;
  readonly procesados: number;
  readonly salidas: readonly Salida[];
  /** Los eventos de la agenda que se procesaron, tal como estaban agendados (el reloj del mundo). Un avance resumido no los detalla. */
  readonly eventosProcesados?: readonly EventoAgendado[];
}

/** Avance normal: procesa cada evento y devuelve todas sus salidas. */
export function avanzarMundo(nucleo: Nucleo, hastaMs: number): ResultadoAvanceMundo {
  const r = avanzar(asegurarAgenda(nucleo), hastaMs, MANEJADORES_DEL_MUNDO);
  const avisos = avisarIncidentes(r.estado);
  return { nucleo: avisos.nucleo, procesados: r.procesados.length, salidas: [...r.salidas, ...avisos.salidas], eventosProcesados: r.procesados.map((p) => p.evento) };
}

/** A partir de cuántos días sin procesar el avance se resume en un solo parte. */
export const DIAS_PARA_RESUMIR = 7;

export interface ResumenDeEmpresa {
  readonly empresaId: string;
  readonly sueldos: number;
  readonly alquileres: number;
  readonly cajaBaja: boolean;
}

/**
 * Avance para ausencias largas: mismas reglas, pero en vez de una salida por pago
 * deja un resumen por empresa (total de sueldos y alquileres del período y si la
 * caja quedó baja al final). Determinístico y barato.
 */
export function avanzarResumido(nucleo: Nucleo, hastaMs: number): ResultadoAvanceMundo & { readonly resumen: readonly ResumenDeEmpresa[] } {
  const r = avanzarMundo(nucleo, hastaMs);
  const porEmpresa = new Map<string, { sueldos: number; alquileres: number; cajaBaja: boolean }>();
  for (const s of r.salidas) {
    const d = s.datos as { empresaId?: string; movimientos?: readonly Movimiento[] };
    if (!d?.empresaId || !nucleo.mundo.empresas[d.empresaId]) continue; // salidas sin empresa (o de una que ya no está) no entran en el resumen
    const acum = porEmpresa.get(d.empresaId) ?? { sueldos: 0, alquileres: 0, cajaBaja: false };
    if (s.tipo === 'movimientos') {
      for (const m of d.movimientos ?? []) {
        if (m.concepto === 'sueldos') acum.sueldos += -m.monto;
        if (m.concepto === 'alquileres') acum.alquileres += -m.monto;
      }
    }
    porEmpresa.set(d.empresaId, acum);
  }
  const resumen: ResumenDeEmpresa[] = [...porEmpresa.entries()].map(([empresaId, a]) => ({
    empresaId,
    sueldos: a.sueldos,
    alquileres: a.alquileres,
    cajaBaja: necesitaRescate(r.nucleo.mundo.empresas[empresaId]!.finanzas),
  }));
  // Lo que les pasó a las naves no se resume: tiene que llegarle a quien va a bordo.
  const salidas: Salida[] = [{ tipo: 'resumen-de-ausencia', datos: { resumen } }, ...r.salidas.filter((s) => s.tipo === 'incidente-de-nave')];
  return { nucleo: r.nucleo, procesados: r.procesados, salidas, resumen };
}
