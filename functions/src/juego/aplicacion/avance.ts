/**
 * Avance del mundo: al abrir la sesión (en línea) y en segundo plano (`motorProgramado` y `colaMotor`).
 * Los efectos de lo que pasó se reparten: lo que se acumula como historia (movimientos, resúmenes)
 * va a los anexos; lo que después dispara avisos (caja baja) va a la bandeja de salida.
 */
import { DIAS_PARA_RESUMIR, asegurarAgenda, EMPRESA_DEL_JUGADOR, type Json, type Nucleo, avanzarMundo, avanzarResumido, personaDeCanal } from '@light-delay/motor';
import { TIPOS_QUE_AVISAN, itemParaAvisar, recortar } from './avisos.js';
import { anexoDeEvento, anexosDeEventos, eventosDeReloj } from './eventos.js';
import { anexoDeNovedad } from './novedades.js';
import { type ConfiguracionDelMotor, CONFIGURACION_POR_DEFECTO, MS_POR_DIA } from './configuracion.js';
import type { Huella } from '../puertos/huella.js';
import type { Anexo, ConsultaMundos, RepositorioMundo } from '../puertos/repositorioMundo.js';
import { type ResultadoOperacion, ejecutarEnUnidad } from './unidadDeTrabajo.js';

export interface RespuestaAvance {
  readonly procesados: number;
  readonly resumido: boolean;
}

/** La operación de la unidad de trabajo que pone el mundo al día hasta `ahoraMs`. */
export function operacionDeAvance(ahoraMs: number): (n: Nucleo) => ResultadoOperacion & { readonly respuesta: RespuestaAvance } {
  return (n) => {
    const hasta = Math.max(ahoraMs, n.avanzadoHasta); // un reloj apenas atrasado no hace retroceder el mundo
    const resumido = hasta - n.avanzadoHasta > DIAS_PARA_RESUMIR * MS_POR_DIA;
    const r = resumido ? avanzarResumido(n, hasta) : avanzarMundo(n, hasta);
    const anexos: Anexo[] = [];
    const salida: Json[] = [];
    let orden = 0;
    for (const s of r.salidas) {
      const novedad = anexoDeNovedad(s, hasta, orden++, r.nucleo);
      if (novedad) anexos.push(novedad);
      const item = { tipo: s.tipo, enMs: hasta, datos: (s.datos ?? null) as Json };
      if (s.tipo === 'mensaje-de-iniciativa') {
        const d = s.datos as { id: string; canalId: string; texto: string; txMs: number; demoraMs: number };
        const rxMs = d.txMs + d.demoraMs;
        anexos.push({
          ruta: `empresas/${EMPRESA_DEL_JUGADOR}/canales/${d.canalId}/mensajes/${d.id}`,
          datos: { de: 'persona', texto: d.texto, txMs: d.txMs, rxMs, ackMs: rxMs, demoraMs: d.demoraMs, visibleDesde: rxMs },
          marcasDeTiempo: ['visibleDesde'],
        });
        // El aviso sale cuando el mensaje llega (la demora de señal), no cuando el motor lo procesa.
        const quien = n.mundo.personas[personaDeCanal(d.canalId) ?? '']?.nombre ?? null;
        salida.push(itemParaAvisar('mensaje-de-persona', { canalId: d.canalId, nombre: quien, texto: recortar(d.texto) }, hasta, ahoraMs, rxMs));
      } else if (TIPOS_QUE_AVISAN.has(s.tipo)) {
        salida.push(itemParaAvisar(item.tipo, item.datos, item.enMs, ahoraMs, ahoraMs));
        // Lo que ya iba a la historia (candidatos, pedidos) sigue yendo, además de avisarse.
        if (s.tipo !== 'caja-baja' && s.tipo !== 'decision-nueva') anexos.push({ datos: item });
      } else anexos.push({ datos: item });
    }
    const eventos = [...anexosDeEventos(r.salidas, hasta, r.nucleo), ...eventosDeReloj(r.eventosProcesados ?? [], r.nucleo).map(anexoDeEvento)]; // el registro de la bandeja de eventos (7 días): lo que el motor avisa y lo que pasó en el reloj
    anexos.push(...eventos);
    return { nucleo: r.nucleo, respuesta: { procesados: r.procesados, resumido }, anexos, salida, ...(eventos.length ? { eventosNuevos: true } : {}) };
  };
}

/** Mundos que el segundo plano debe avanzar: con eventos vencidos y no hibernados. */
export async function mundosParaAvanzar(
  consulta: ConsultaMundos,
  ahoraMs: number,
  config: ConfiguracionDelMotor = CONFIGURACION_POR_DEFECTO,
): Promise<readonly { readonly mundoId: string; readonly proximoEventoMs: number }[]> {
  const todos = await consulta.mundosConEventosVencidos(ahoraMs);
  const corte = ahoraMs - config.diasHibernacion * MS_POR_DIA;
  return todos.filter((m) => m.ultimaAperturaMs >= corte).map(({ mundoId, proximoEventoMs }) => ({ mundoId, proximoEventoMs }));
}

/**
 * Avanza un mundo desde el segundo plano. La clave de idempotencia sale del mundo y del
 * evento que lo hizo vencer, así una tarea repetida no procesa dos veces lo mismo.
 */
export function avanzarEnSegundoPlano(repo: RepositorioMundo, huella: Huella, mundoId: string, proximoEventoMs: number, ahoraMs: number) {
  return ejecutarEnUnidad(repo, huella, {
    mundoId,
    idempotencia: `motor-${mundoId}-${proximoEventoMs}`,
    ahoraMs,
    operacion: operacionDeAvance(ahoraMs),
  });
}

/** Cada cuántos minutos se revisan las agendas de todos los mundos (una vez por hora). */
export const MINUTOS_ENTRE_REVISIONES_DE_AGENDA = 60;

/** Mundos no hibernados que no están ya en la lista de los que avanzan: son los quietos, sin nada vencido. */
export async function mundosQuietosParaCompletarAgenda(
  consulta: ConsultaMundos,
  ahoraMs: number,
  yaAvanzados: ReadonlySet<string>,
  config: ConfiguracionDelMotor = CONFIGURACION_POR_DEFECTO,
): Promise<readonly string[]> {
  const corte = ahoraMs - config.diasHibernacion * MS_POR_DIA;
  return (await consulta.todosLosMundos()).filter((m) => m.ultimaAperturaMs >= corte && !yaAvanzados.has(m.mundoId)).map((m) => m.mundoId);
}

/**
 * Completa la agenda de un mundo quieto con lo que le falte (pagos, pedido, despertador diario de quien lleva la empresa):
 * `asegurarAgenda` solo corre al avanzar, y un mundo sin nada vencido no avanza. No usa IA. Una vez por hora por mundo.
 */
export function completarAgendaEnSegundoPlano(repo: RepositorioMundo, huella: Huella, mundoId: string, ahoraMs: number) {
  const hora = Math.floor(ahoraMs / (MINUTOS_ENTRE_REVISIONES_DE_AGENDA * 60_000));
  return ejecutarEnUnidad(repo, huella, {
    mundoId,
    idempotencia: `agenda-${mundoId}-${hora}`,
    ahoraMs,
    operacion: (n) => ({ nucleo: asegurarAgenda(n), respuesta: { completada: true } }),
  });
}
