/**
 * Eventos en pleno viaje (etapa 6.3): al salir una nave se sortea un suceso a mitad de camino y quien
 * corresponde le escribe al dueño por iniciativa propia. El mensaje sale con la demora de señal de
 * quien lo manda. Por ahora los eventos solo informan; sin decisiones ni costos (llegan en 6.4).
 */
import type { Manejador, NuevoEvento } from './agenda.js';
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { UBICACION_DEL_JUGADOR, idDeCanal } from './comunicaciones.js';
import { demoraSenialSegundos } from './espacio.js';
import type { DatosMundo } from './nucleo.js';
import { type ClaseDeEvento, DECISION_VENCE, PLANTILLAS, PLAZO_DE_DECISION_MS, decisionesDe, podarDecisiones } from './decisiones.js';
import { ubicacionEnTrayectoria } from './trayectoria.js';

export const EVENTO_DE_VIAJE = 'evento-de-viaje';

const CLASES: readonly ClaseDeEvento[] = ['averia', 'tormenta', 'cliente'];

/** Ocurre entre el 25 % y el 75 % del viaje (propuesta). */
export function sortearEventoDeViaje(azar: EstadoAzar, pedidoId: string, salidaMs: number, llegadaMs: number): { readonly evento: NuevoEvento; readonly azar: EstadoAzar } {
  const c = enteroEntre(azar, 0, CLASES.length - 1);
  const f = enteroEntre(c.azar, 25, 75);
  const en = salidaMs + Math.round(((llegadaMs - salidaMs) * f.valor) / 100);
  return { evento: { en, tipo: EVENTO_DE_VIAJE, datos: { pedidoId, clase: CLASES[c.valor]! } }, azar: f.azar };
}

const TEXTOS: Readonly<Record<ClaseDeEvento, (carga: string, quien: { nombre: string; empresa: string }) => string>> = {
  averia: (carga) => `Jefe, tuvimos una falla menor en el control térmico. La estamos compensando a mano y la carga (${carga.toLowerCase()}) no corre riesgo. Sigo adelante y te aviso si cambia algo.`,
  tormenta: () => 'Jefe, el control de tráfico orbital avisó de una tormenta solar. Mantenemos el rumbo con los sistemas blindados y la tripulación en la zona protegida. Te cuento cuando pase.',
  cliente: (carga, q) => `Hola. Soy ${q.nombre.split(' ')[0]}, de ${q.empresa}. Vi que ya salió lo nuestro (${carga.toLowerCase()}). Cuando puedas, me gustaría hablar con vos sobre cómo seguimos trabajando juntos.`,
};

export const manejadorEventoDeViaje: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { pedidoId, clase } = evento.datos as { pedidoId: string; clase: ClaseDeEvento };
  const pedido = mundo.pedidos?.[pedidoId];
  if (!pedido || pedido.estado !== 'en-curso') return { mundo, azar };
  const nave = pedido.activoId ? mundo.activos[pedido.activoId] : undefined;
  // Quien se comunica en nombre del cliente es su persona de contacto (la de la empresa que hizo el pedido), sea cual sea el cliente.
  const personaId = clase === 'cliente' ? Object.values(mundo.personas).find((x) => x.empresaId === pedido.clienteId)?.id : pedido.pilotoId;
  const persona = personaId ? mundo.personas[personaId] : undefined;
  if (!persona || !personaId) return { mundo, azar };
  const desde = clase === 'cliente' ? persona.ubicacion : nave?.trayectoria ? ubicacionEnTrayectoria(nave.trayectoria, evento.en) : persona.ubicacion;
  const demoraMs = Math.round(demoraSenialSegundos(UBICACION_DEL_JUGADOR, desde, evento.en) * 1000);
  const plantilla = clase === 'cliente' ? undefined : PLANTILLAS[clase];
  const decisionId = `dec-${pedidoId}`;
  const decision = plantilla
    ? { id: decisionId, empresaId: pedido.empresaId, pedidoId, ...plantilla, venceMs: evento.en + demoraMs + PLAZO_DE_DECISION_MS, estado: 'abierta' as const }
    : undefined;
  return {
    mundo: decision ? { ...mundo, decisiones: { ...podarDecisiones(decisionesDe(mundo), evento.en), [decisionId]: decision } } : mundo, // de paso se podan las resueltas viejas
    azar,
    nuevos: decision ? [{ en: decision.venceMs, tipo: DECISION_VENCE, datos: { decisionId } }] : [],
    salidas: [
      ...(decision ? [{ tipo: 'decision-nueva', datos: { empresaId: pedido.empresaId, decisionId, titulo: decision.titulo, venceMs: decision.venceMs } }] : []),
      {
        tipo: 'mensaje-de-iniciativa',
        datos: { id: `ini-${pedidoId}-${clase}`, canalId: idDeCanal(personaId), texto: TEXTOS[clase](pedido.carga, { nombre: persona.nombre, empresa: mundo.empresas[persona.empresaId ?? '']?.nombre ?? 'el cliente' }), txMs: evento.en, demoraMs },
      },
    ],
  };
};
