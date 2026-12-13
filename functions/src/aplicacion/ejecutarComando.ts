import { PedidoComando, type RespuestaComando, mundoDe } from '@light-delay/modelo';
import { AvisoInvalido, EMPRESA_DEL_JUGADOR, type Json, publicarAviso, aplicarPropuestas, crearPartida, migrar, personaDeCanal, planificarMensaje } from '@light-delay/motor';
import type { Huella } from '../puertos/huella.js';
import type { CuotaIA } from '../puertos/cuotaIA.js';
import type { ModeloIA } from '../puertos/modeloIA.js';
import type { Reloj } from '../puertos/reloj.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { operacionDeAvance } from './avance.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { EsquemaRespuesta, type RespuestaIA, SISTEMA_RESPONDER, usuarioParaResponder } from './contextoIA.js';
import { MundoInexistente, crearEnUnidad, ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type CodigoDeError = 'no-autenticado' | 'pedido-invalido' | 'sin-partida';

/** Error de negocio; la capa de entrada lo traduce al error que ve la PWA. */
export class ErrorDeComando extends Error {
  constructor(
    readonly codigo: CodigoDeError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorDeComando';
  }
}

export interface Dependencias {
  reloj: Reloj;
  repositorio: RepositorioMundo;
  huella: Huella;
  /** Si no hay modelo (o falla), las respuestas salen de plantillas del motor. */
  modelo?: ModeloIA;
  /** Sin cuota, la IA no tiene límite diario. */
  cuota?: CuotaIA;
  cuotaDiariaIA?: number;
}

/** Semilla del azar derivada de la clave de idempotencia: reintentar da el mismo mundo. */
const semillaDe = (huella: Huella, idempotencia: string): number => parseInt(huella(idempotencia).slice(0, 8), 16);

const aJson = (x: unknown): Json => JSON.parse(JSON.stringify(x)) as Json;

const ESPERA_MAXIMA_IA_MS = 15_000;

/** Pide la respuesta a la IA fuera de toda transacción. Si no hay modelo, falla o tarda, devuelve `null` y se usa la plantilla. */
async function respuestaDeIA(deps: Dependencias, uid: string, personaId: string, canalId: string, texto: string, idempotencia: string): Promise<{ r: RespuestaIA; uso: unknown } | null> {
  if (!deps.modelo) return null;
  const dia = deps.reloj.ahora().toISOString().slice(0, 10);
  let reservada = false;
  try {
    const previo = await deps.repositorio.transaccion(mundoDe(uid), async (tx) => ({
      comando: await tx.leerComando(idempotencia),
      nucleo: await tx.leerNucleo(),
      recientes: await tx.leerMensajesRecientes(`empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes`, 8),
    }));
    if (previo.comando || !previo.nucleo) return null; // ya procesado (no se gasta IA) o sin mundo
    if (deps.cuota) {
      if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) return null; // sin cupo: plantilla
      reservada = true;
    }
    const nucleo = migrar(previo.nucleo.guardado);
    const pedido = { tarea: 'responder' as const, sistema: SISTEMA_RESPONDER, usuario: usuarioParaResponder(nucleo, personaId, texto, previo.recientes), esquema: EsquemaRespuesta, limiteTokensSalida: 300 };
    const timeout = new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('La IA tardó demasiado')), ESPERA_MAXIMA_IA_MS));
    const { salida, uso } = await Promise.race([deps.modelo.generar(pedido), timeout]);
    return { r: salida, uso };
  } catch {
    if (reservada) await deps.cuota?.devolver(uid, dia).catch(() => undefined); // la llamada falló: el cupo no se gasta
    return null;
  }
}

/** Caso de uso: valida el pedido y ejecuta el comando. */
export async function ejecutarComando(uid: string | undefined, datos: unknown, deps: Dependencias): Promise<RespuestaComando> {
  if (!uid) throw new ErrorDeComando('no-autenticado', 'Tenés que iniciar sesión.');

  const pedido = PedidoComando.safeParse(datos);
  if (!pedido.success) throw new ErrorDeComando('pedido-invalido', 'El pedido no es válido.');

  const { cmd, idempotencia } = pedido.data;
  const ahora = deps.reloj.ahora();
  switch (cmd.tipo) {
    case 'ping':
      return { tipo: 'pong', uid, ahora: ahora.toISOString() };
    case 'abrirSesion': {
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ahora.getTime(),
          apertura: true,
          operacion: operacionDeAvance(ahora.getTime()),
        });
        const { procesados, resumido } = r.respuesta as { procesados: number; resumido: boolean };
        return { tipo: 'sesion-abierta', procesados, resumido };
      } catch (e) {
        if (e instanceof MundoInexistente) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
        throw e;
      }
    }
    case 'enviarMensaje': {
      const personaId = personaDeCanal(cmd.canalId);
      const ms = ahora.getTime();
      const ia = personaId ? await respuestaDeIA(deps, uid, personaId, cmd.canalId, cmd.texto, idempotencia) : null;
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ms,
          operacion: (n) => {
            const persona = personaId ? n.mundo.personas[personaId] : undefined;
            const empresa = persona?.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
            const accesible = persona && (persona.empresaId === EMPRESA_DEL_JUGADOR || empresa?.duenoUid === null);
            if (!personaId || !persona || !accesible) throw new ErrorDeComando('pedido-invalido', 'Ese canal no existe.');
            const p = planificarMensaje(n, personaId, ms);
            // Si contestó la IA, su texto reemplaza al de la plantilla (los tiempos son los del motor) y el motor valida lo que propone.
            const texto = ia ? ia.r.texto : p.plan.respuesta.texto;
            const validadas = ia ? aplicarPropuestas({ ...n, azar: p.azar }, personaId, ia.r.propuestas) : null;
            const ruta = `empresas/${EMPRESA_DEL_JUGADOR}/canales/${cmd.canalId}/mensajes`;
            const base = { demoraMs: p.plan.demoraMs, marcasDeTiempo: ['visibleDesde'] };
            const mio = { de: 'jugador', texto: cmd.texto, txMs: p.plan.txMs, rxMs: p.plan.rxMs, ackMs: p.plan.ackMs, demoraMs: base.demoraMs, visibleDesde: p.plan.txMs };
            const suyo = { de: 'persona', texto, txMs: p.plan.respuesta.envioMs, rxMs: p.plan.respuesta.llegadaMs, ackMs: p.plan.respuesta.llegadaMs, demoraMs: base.demoraMs, visibleDesde: p.plan.respuesta.llegadaMs };
            const respuesta: RespuestaComando = { tipo: 'mensaje-enviado', mensajeId: idempotencia, demoraMs: p.plan.demoraMs, txMs: p.plan.txMs, rxMs: p.plan.rxMs, ackMs: p.plan.ackMs };
            return {
              nucleo: validadas ? validadas.nucleo : { ...n, azar: p.azar },
              respuesta,
              anexos: [
                ...(ia ? [{ datos: { tipo: 'uso-ia', enMs: ms, personaId, uso: aJson(ia.uso), aplicadas: aJson(validadas!.aplicadas), rechazadas: aJson(validadas!.rechazadas) } }] : []),
                { ruta: `${ruta}/${idempotencia}`, datos: mio, marcasDeTiempo: base.marcasDeTiempo },
                { ruta: `${ruta}/${idempotencia}-r`, datos: suyo, marcasDeTiempo: base.marcasDeTiempo },
              ],
            };
          },
        });
        return r.respuesta as RespuestaComando;
      } catch (e) {
        if (e instanceof MundoInexistente) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
        throw e;
      }
    }
    case 'publicarAviso': {
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ahora.getTime(),
          operacion: (n) => {
            try {
              const p = publicarAviso(n, EMPRESA_DEL_JUGADOR, cmd.puesto, ahora.getTime());
              return { nucleo: p.nucleo, respuesta: { tipo: 'aviso-publicado', avisoId: p.avisoId } satisfies RespuestaComando };
            } catch (e) {
              if (e instanceof AvisoInvalido) throw new ErrorDeComando('pedido-invalido', e.message);
              throw e;
            }
          },
        });
        return r.respuesta as RespuestaComando;
      } catch (e) {
        if (e instanceof MundoInexistente) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
        throw e;
      }
    }
    case 'crearPartida': {
      const mundoId = mundoDe(uid);
      const respuesta: RespuestaComando = { tipo: 'partida-creada', mundoId };
      const r = await crearEnUnidad(deps.repositorio, deps.huella, {
        mundoId,
        idempotencia,
        ahoraMs: ahora.getTime(),
        miembros: [uid],
        nucleo: crearPartida({
          semilla: semillaDe(deps.huella, idempotencia),
          ahoraMs: ahora.getTime(),
          duenoUid: uid,
          nombreEmpresa: cmd.nombreEmpresa,
          rubro: cmd.rubro,
        }),
        respuesta,
      });
      return r.respuesta as RespuestaComando;
    }
    default: {
      const inalcanzable: never = cmd;
      throw new ErrorDeComando('pedido-invalido', `Comando desconocido: ${JSON.stringify(inalcanzable)}`);
    }
  }
}
