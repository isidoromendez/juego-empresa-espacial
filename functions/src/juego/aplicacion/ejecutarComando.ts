import { PedidoComando, type PlantillaDeRubro, type RespuestaComando, mundoDe } from '@light-delay/modelo';
import { AvisoInvalido, DecisionInvalida, normalizarEcosistema, type Ecosistema, decidir, EMPRESA_DEL_JUGADOR, PedidoInvalido, PersonalInvalido, aceptarPedido, contratar, descartarCandidato, despedir, type HechosDelInforme, type Json, RRHH_DEL_JUGADOR, guardarInforme, hechosDelInforme, informeBase, publicarAviso, aplicarPropuestas, crearPartida, migrar, personaDeCanal, planificarMensaje, aQuienLeToca, empresaDeCanal, noLeidosDelCanal, marcarLeidoCanal, demoraSenialSegundos, UBICACION_DEL_JUGADOR, type MensajeDelEquipo } from '@light-delay/motor';
import { MAX_MENSAJES_SIN_LEER_POR_DESPERTAR, MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL } from '@light-delay/contrato';
import type { AvisoPush, Notificador, RegistroDeAvisos } from '../puertos/avisos.js';
import type { Huella } from '../puertos/huella.js';
import type { Despertador } from '../puertos/despertador.js';
import type { CuotaIA } from '../puertos/cuotaIA.js';
import type { ModeloIA, PedidoIA } from '../puertos/modeloIA.js';
import type { Reloj } from '../puertos/reloj.js';
import type { Anexo, RepositorioMundo } from '../puertos/repositorioMundo.js';
import { operacionDeAvance } from './avance.js';
import { itemParaAvisar, recortar } from './avisos.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { plantillaDesdeIA, plantillaGenerica, plantillaManual } from './plantillas.js';
import { catalogoDeCharla, duenoDeCharla, FUNCION_GASTAR, INSTRUCCIONES_DE_CHARLA, INSTRUCCIONES_DE_INFORME, novedadesDeInforme, MEMORIA_PERMITIDA, novedadesDeCharla } from './charla.js';
import { EsquemaPlantilla, FORMATO_PLANTILLA, SISTEMA_PLANTILLA, usuarioParaPlantilla, EsquemaEcosistema, FORMATO_ECOSISTEMA, SISTEMA_ECOSISTEMA, usuarioParaEcosistema, } from './contextoIA.js';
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
  /** Los hábitos de una persona (por ahora, cuánto tarda en contestar). Sin esto, se usa el tiempo de base. */
  costumbresDe?: (mundoId: string, personaId: string, ahoraMs: number) => Promise<{ readonly tiempoDeRespuestaS?: number }>;
  reloj: Reloj;
  repositorio: RepositorioMundo;
  huella: Huella;
  /** Para lo que el juego le pide a la IA directamente (nombres del ecosistema, plantilla del rubro, informe). */
  modelo?: ModeloIA;
  /** Para que la persona conteste en la charla: la despierta el proveedor de personas. Sin esto (o si falla), no contesta: no hay respuestas armadas. */
  despertador?: Despertador;
  /** Sin cuota, la IA no tiene límite diario. */
  cuota?: CuotaIA;
  cuotaDiariaIA?: number;
  cuotaDiariaIAPorMiembro?: number;
  /** Lo que se vio de un candidato en la entrevista (lo aporta el proveedor de personas); sin esto, nada especial. */
  entrevistaDe?: (mundoId: string, personaId: string) => Promise<string | null>;
  /** Para el push de prueba del diagnóstico; sin esto el comando no manda nada. */
  avisos?: { registro: RegistroDeAvisos; notificador: Notificador };
}

/** Semilla del azar derivada de la clave de idempotencia: reintentar da el mismo mundo. */
const semillaDe = (huella: Huella, idempotencia: string): number => parseInt(huella(idempotencia).slice(0, 8), 16);

/** Mensaje de iniciativa de una persona, visible `esperaMs` después de ahora (para las escenas de la primera sesión). */
function mensajeDePersona(canalId: string, id: string, texto: string, ahoraMs: number, esperaMs: number) {
  const rxMs = ahoraMs + esperaMs;
  return {
    ruta: `empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes/${id}`,
    datos: { de: 'persona', texto, txMs: ahoraMs, rxMs, ackMs: rxMs, demoraMs: esperaMs, visibleDesde: rxMs } as { [k: string]: Json },
    marcasDeTiempo: ['visibleDesde'],
  };
}

const TEXTO_DE_BIENVENIDA = 'Hola, jefe. Soy Marina Soler, tu jefa de RRHH. Lo primero es conseguir un piloto: publicá un aviso en Equipo y en unos minutos se postulan tres candidatos. Cuando quieras, pedime un informe de cada uno y te cuento qué impresión me dejaron.';

export const IMAGEN_DE_PRUEBA = 'https://light-delay.web.app/push-prueba.png';

/** Aviso completo (título, texto, imagen, enlace) para ver cómo llega un push. El código lo identifica. */
export const avisoDePrueba = (codigo: string): AvisoPush => ({
  titulo: `Prueba de aviso · ${codigo}`,
  texto: `Así se ve un aviso de Light Delay: título, texto e imagen. Código ${codigo}. Tocalo y te lleva a Hoy.`,
  etiqueta: `prueba-${codigo}`,
  enlace: '/?pestana=hoy',
  imagen: IMAGEN_DE_PRUEBA,
});

export const textoDelGancho = (duracionMs: number): string => {
  const dias = Math.max(1, Math.round(duracionMs / 86_400_000));
  return `Jefe, despegamos. Vamos rumbo a la Luna y llegamos en unos ${dias} día${dias === 1 ? '' : 's'}. Te escribo si pasa algo en el camino.`;
};

const aJson = (x: unknown): Json => JSON.parse(JSON.stringify(x)) as Json;

const ESPERA_MAXIMA_IA_MS = 15_000;

/** Llama al modelo con cupo diario, espera máxima y devolución del cupo si falla. `null` = usar la plantilla. */
export async function llamarModelo<T>(deps: Pick<Dependencias, 'reloj' | 'modelo' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'>, uid: string, pedido: PedidoIA<T>, personaId?: string): Promise<{ salida: T; uso: unknown } | null> {
  if (!deps.modelo) return null;
  const dia = deps.reloj.ahora().toISOString().slice(0, 10);
  let reservada = false;
  let reservadaDelMiembro = false;
  try {
    if (deps.cuota) {
      if (personaId) {
        if (!(await deps.cuota.reservarDeMiembro(uid, dia, personaId, deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro))) return null; // ese miembro ya gastó su cupo: plantilla
        reservadaDelMiembro = true;
      }
      if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
        if (reservadaDelMiembro) await deps.cuota.devolverDeMiembro(uid, dia, personaId!).catch(() => undefined);
        return null; // sin cupo: plantilla
      }
      reservada = true;
    }
    const timeout = new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('La IA tardó demasiado')), ESPERA_MAXIMA_IA_MS));
    const r = await Promise.race([deps.modelo.generar(pedido), timeout]);
    await deps.cuota?.registrar(uid, dia, pedido.tarea, r.uso).catch(() => undefined); // el tablero de costo no puede romper la llamada
    return r;
  } catch {
    if (reservada) await deps.cuota?.devolver(uid, dia).catch(() => undefined); // la llamada falló: el cupo no se gasta
    if (reservadaDelMiembro) await deps.cuota?.devolverDeMiembro(uid, dia, personaId!).catch(() => undefined);
    return null;
  }
}

/** Hace la llamada con cupo diario del jugador y del miembro, espera máxima y devolución del cupo si falla. `null` = no se hizo. */
export async function conCupo<T>(deps: Pick<Dependencias, 'reloj' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'>, uid: string, personaId: string, llamada: () => Promise<T>): Promise<T | null> {
  const dia = deps.reloj.ahora().toISOString().slice(0, 10);
  let reservada = false;
  let reservadaDelMiembro = false;
  try {
    if (deps.cuota) {
      if (!(await deps.cuota.reservarDeMiembro(uid, dia, personaId, deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro))) return null;
      reservadaDelMiembro = true;
      if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
        await deps.cuota.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
        return null;
      }
      reservada = true;
    }
    const timeout = new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('La IA tardó demasiado')), ESPERA_MAXIMA_IA_MS));
    const r = await Promise.race([llamada(), timeout]);
    await deps.cuota?.registrar(uid, dia, 'responder', { modelo: 'proveedor-de-personas', tokensEntrada: 0, tokensSalida: 0, ms: 0 }).catch(() => undefined);
    return r;
  } catch {
    if (reservada) await deps.cuota?.devolver(uid, dia).catch(() => undefined);
    if (reservadaDelMiembro) await deps.cuota?.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
    return null;
  }
}

/** Lo que contestó la persona en la charla: su mensaje y, si lo hubo, el gasto que propuso. */
interface RespuestaDeCharla {
  readonly texto: string;
  readonly gasto?: { readonly monto: number; readonly concepto: string };
}

/** Despierta a la persona (fuera de toda transacción) para que conteste. Sin despertador, sin cupo, con falla o sin mensaje, devuelve `null` y la persona no contesta. */
async function respuestaDeCharla(deps: Dependencias, uid: string, personaId: string, canalId: string, texto: string, idempotencia: string, opciones: { readonly claveDelProveedor?: string; readonly enCanalDeEmpresa?: boolean; readonly alLeer?: () => void } = {}): Promise<RespuestaDeCharla | null> {
  if (!deps.despertador) return null;
  try {
    const previo = await deps.repositorio.transaccion(mundoDe(uid), async (tx) => ({
      comando: await tx.leerComando(idempotencia),
      nucleo: await tx.leerNucleo(),
      recientes: await tx.leerMensajesRecientes(`empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes`, opciones.enCanalDeEmpresa ? 3 * MAX_MENSAJES_SIN_LEER_POR_DESPERTAR : 8),
    }));
    if (previo.comando || !previo.nucleo) return null; // ya procesado (no se gasta IA) o sin mundo
    const nucleo = migrar(previo.nucleo.guardado);
    const persona = nucleo.mundo.personas[personaId];
    if (!persona) return null;
    const ahoraMs = deps.reloj.ahora().getTime();
    const recibidoMs = ahoraMs + Math.round(demoraSenialSegundos(UBICACION_DEL_JUGADOR, persona.ubicacion, ahoraMs) * 1000);
    const delEquipo: MensajeDelEquipo[] = opciones.enCanalDeEmpresa
      ? previo.recientes.flatMap((m) => {
          if (m.txMs === undefined) return [];
          if (m.de === 'jugador') return [{ deId: 'jugador', deNombre: 'Jefe', texto: m.texto, txMs: m.txMs }];
          return m.deId && m.deNombre ? [{ deId: m.deId, deNombre: m.deNombre, texto: m.texto, txMs: m.txMs }] : [];
        })
      : [];
    const contexto = {
      escritoMs: ahoraMs,
      recibidoMs,
      ...(opciones.enCanalDeEmpresa ? { canalDeEmpresa: { noLeidos: noLeidosDelCanal(nucleo, personaId, delEquipo, recibidoMs, MAX_MENSAJES_SIN_LEER_POR_DESPERTAR) } } : {}),
    };
    const entrada = {
      identidad: { clienteId: 'light-delay', mundoId: mundoDe(uid) },
      personaId,
      duenoId: duenoDeCharla,
      idempotencia: `charla-${opciones.claveDelProveedor ?? idempotencia}`.slice(0, 64),
      ahoraMs,
      motivo: { tipo: 'mensaje-del-dueno' as const, origen: 'dueno' as const },
      novedades: novedadesDeCharla(nucleo, personaId, texto, previo.recientes, contexto),
      rol: persona.puesto,
      catalogo: catalogoDeCharla(persona.puesto),
      memoriaPermitida: { criterio: [...MEMORIA_PERMITIDA.criterio], costumbre: [...MEMORIA_PERMITIDA.costumbre] },
      instruccionesDelJuego: INSTRUCCIONES_DE_CHARLA,
    };
    const r = await conCupo(deps, uid, personaId, () => deps.despertador!.despertar(entrada));
    if (r) opciones.alLeer?.(); // la persona se despertó de verdad (aunque elija no escribir): leyó lo que le llegó
    const mensaje = r?.mensaje?.texto;
    if (!r || !mensaje) return null;
    const g = r.accion?.funcion === FUNCION_GASTAR ? r.accion.argumentos : undefined;
    const monto = g ? Number(g['monto']) : NaN;
    return { texto: mensaje, ...(g && Number.isFinite(monto) ? { gasto: { monto, concepto: String(g['concepto'] ?? 'gasto').slice(0, 80) } } : {}) };
  } catch {
    return null;
  }
}

/**
 * Un mensaje del dueño en el canal de la empresa: lo leen todos los miembros, cada uno cuando le llega la señal (según dónde
 * está). Solo se despierta a quienes les toca (los nombra o nombra su puesto), con un tope, y cada uno decide si contesta.
 * Las respuestas no despiertan a nadie más: no hay cadenas entre miembros.
 */
async function enviarAlCanalDeEmpresa(deps: Dependencias, uid: string, empresaId: string, canalId: string, texto: string, idempotencia: string, ms: number): Promise<RespuestaComando> {
  if (empresaId !== EMPRESA_DEL_JUGADOR) throw new ErrorDeComando('pedido-invalido', 'Ese canal no existe.');
  const mundoId = mundoDe(uid);
  const previo = await deps.repositorio.transaccion(mundoId, async (tx) => ({ comando: await tx.leerComando(idempotencia), nucleo: await tx.leerNucleo() }));
  if (!previo.nucleo) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
  const leido = migrar(previo.nucleo.guardado);
  const tocan = previo.comando ? [] : aQuienLeToca(leido, empresaId, texto, MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL);
  const habitos = new Map<string, number | undefined>();
  const contestaciones = new Map<string, RespuestaDeCharla | null>();
  /** Quiénes se despertaron de verdad: si la IA falló o no hubo cupo, no leyeron nada y lo no leído les sigue esperando. */
  const leyeron = new Set<string>();
  await Promise.all(
    Object.values(leido.mundo.personas)
      .filter((p) => p.empresaId === empresaId && !p.candidatura)
      .map(async (p) => {
        habitos.set(p.id, (await deps.costumbresDe?.(mundoId, p.id, ms).catch(() => undefined))?.tiempoDeRespuestaS);
        if (tocan.includes(p.id)) contestaciones.set(p.id, await respuestaDeCharla(deps, uid, p.id, canalId, texto, idempotencia, { claveDelProveedor: `${idempotencia}-${p.id}`, enCanalDeEmpresa: true, alLeer: () => leyeron.add(p.id) }));
      }),
  );
  try {
    const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
      mundoId,
      idempotencia,
      ahoraMs: ms,
      operacion: (n) => {
        const miembros = Object.values(n.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura);
        if (miembros.length === 0) throw new ErrorDeComando('pedido-invalido', 'Ese canal no existe.');
        let nucleo = n;
        const planes = new Map<string, ReturnType<typeof planificarMensaje>['plan']>();
        for (const m of miembros) {
          const p = planificarMensaje(nucleo, m.id, ms, habitos.get(m.id));
          nucleo = { ...nucleo, azar: p.azar };
          planes.set(m.id, p.plan);
        }
        // Mi mensaje llega a cada uno a su hora; la confirmación completa es cuando volvió la del último.
        // Los que se despertaron leyeron todo lo que les había llegado hasta que les llegó este mensaje.
        nucleo = marcarLeidoCanal(nucleo, new Map(tocan.filter((id) => leyeron.has(id)).map((id) => [id, planes.get(id)?.rxMs] as const).filter((x): x is [string, number] => x[1] !== undefined)));
        const demoraMs = Math.max(...[...planes.values()].map((p) => p.demoraMs));
        const rxMs = Math.max(...[...planes.values()].map((p) => p.rxMs));
        const ackMs = Math.max(...[...planes.values()].map((p) => p.ackMs));
        const ruta = `empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes`;
        const marcas = ['visibleDesde'];
        const anexos: Anexo[] = [{ ruta: `${ruta}/${idempotencia}`, datos: { de: 'jugador', texto, txMs: ms, rxMs, ackMs, demoraMs, visibleDesde: ms }, marcasDeTiempo: marcas }];
        const salida: ReturnType<typeof itemParaAvisar>[] = [];
        for (const m of miembros) {
          const c = contestaciones.get(m.id);
          const plan = planes.get(m.id)!;
          if (!c) continue;
          const validadas = c.gasto ? aplicarPropuestas(nucleo, m.id, [{ tipo: 'gastar', monto: c.gasto.monto, concepto: c.gasto.concepto }]) : null;
          if (validadas) nucleo = validadas.nucleo;
          anexos.push({ datos: { tipo: 'uso-ia', enMs: ms, personaId: m.id, aplicadas: aJson(validadas?.aplicadas ?? []), rechazadas: aJson(validadas?.rechazadas ?? []) } });
          anexos.push({ ruta: `${ruta}/${idempotencia}-r-${m.id}`, datos: { de: 'persona', deId: m.id, deNombre: m.nombre, texto: c.texto, txMs: plan.respuesta.envioMs, rxMs: plan.respuesta.llegadaMs, ackMs: plan.respuesta.llegadaMs, demoraMs: plan.demoraMs, visibleDesde: plan.respuesta.llegadaMs }, marcasDeTiempo: marcas });
          salida.push(itemParaAvisar('mensaje-de-persona', { canalId, nombre: m.nombre, texto: recortar(c.texto) }, ms, ms, plan.respuesta.llegadaMs));
        }
        const respuesta: RespuestaComando = { tipo: 'mensaje-enviado', mensajeId: idempotencia, demoraMs, txMs: ms, rxMs, ackMs };
        return { nucleo, respuesta, anexos, salida };
      },
    });
    return r.respuesta as RespuestaComando;
  } catch (e) {
    if (e instanceof MundoInexistente) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
    throw e;
  }
}

/** La jefa de RRHH escribe el informe (la despierta el proveedor); `null` si no hay proveedor, no hay cupo o falla (entonces va la plantilla). */
async function informeDeRRHH(deps: Dependencias, uid: string, rrhhId: string, hechos: HechosDelInforme, idempotencia: string): Promise<{ texto: string } | null> {
  const despertador = deps.despertador;
  if (!despertador) return null;
  const rrhh = await deps.repositorio.transaccion(mundoDe(uid), async (tx) => (await tx.leerNucleo())?.guardado).then((g) => (g ? migrar(g).mundo.personas[rrhhId] : undefined)).catch(() => undefined);
  if (!rrhh) return null;
  const entrada = {
    identidad: { clienteId: 'light-delay', mundoId: mundoDe(uid) },
    personaId: rrhhId,
    duenoId: duenoDeCharla,
    idempotencia: `informe-${idempotencia}`.slice(0, 64),
    ahoraMs: deps.reloj.ahora().getTime(),
    motivo: { tipo: 'mensaje-del-dueno' as const, origen: 'dueno' as const },
    novedades: novedadesDeInforme(hechos),
    rol: rrhh.puesto,
    catalogo: [],
    instruccionesDelJuego: INSTRUCCIONES_DE_INFORME,
  };
  const r = await conCupo(deps, uid, rrhhId, () => despertador.despertar(entrada));
  const texto = r?.mensaje?.texto?.trim();
  return texto ? { texto } : null;
}

/** Plantilla del rubro: a mano si es de las tres del catálogo; si no, la arma la IA (validada contra el catálogo) o va la genérica. */
async function plantillaDelRubro(deps: Dependencias, uid: string, nombreEmpresa: string, rubro: string): Promise<PlantillaDeRubro> {
  const manual = plantillaManual(rubro);
  if (manual) return manual;
  const r = await llamarModelo(deps, uid, { tarea: 'plantilla' as const, sistema: SISTEMA_PLANTILLA, usuario: usuarioParaPlantilla(nombreEmpresa, rubro), esquema: EsquemaPlantilla, limiteTokensSalida: 300, formatoJson: FORMATO_PLANTILLA });
  return (r && plantillaDesdeIA(rubro, r.salida)) ?? plantillaGenerica(rubro);
}

/** Nombres del ecosistema con IA; `null` (lista por semilla) si no hay IA, no hay cupo, falla o devuelve algo que no sirve. */
async function ecosistemaDeIA(deps: Dependencias, uid: string, nombreEmpresa: string, rubro: string): Promise<{ eco: Ecosistema; uso: unknown } | null> {
  const r = await llamarModelo(deps, uid, { tarea: 'ecosistema' as const, sistema: SISTEMA_ECOSISTEMA, usuario: usuarioParaEcosistema(nombreEmpresa, rubro), esquema: EsquemaEcosistema, limiteTokensSalida: 200, formatoJson: FORMATO_ECOSISTEMA });
  const eco = r ? normalizarEcosistema(r.salida) : null;
  const propio = nombreEmpresa.trim().toLowerCase();
  return r && eco && eco.orbital.toLowerCase() !== propio && eco.selene.empresa.toLowerCase() !== propio ? { eco, uso: r.uso } : null;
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
    case 'probarPush': {
      const dispositivos = deps.avisos ? await deps.avisos.registro.dispositivos(uid) : [];
      if (!deps.avisos || dispositivos.length === 0) return { tipo: 'push-probado', dispositivos: 0, enviados: 0 };
      const r = await deps.avisos.notificador.enviar(dispositivos.map((x) => x.token), avisoDePrueba(cmd.codigo));
      const malos = new Set(r.invalidos);
      for (const x of dispositivos) if (malos.has(x.token)) await deps.avisos.registro.quitar(uid, x.id);
      return { tipo: 'push-probado', dispositivos: dispositivos.length, enviados: r.aceptados };
    }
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
      const empresaDelCanal = empresaDeCanal(cmd.canalId);
      if (empresaDelCanal !== null) return enviarAlCanalDeEmpresa(deps, uid, empresaDelCanal, cmd.canalId, cmd.texto, idempotencia, ahora.getTime());
      const personaId = personaDeCanal(cmd.canalId);
      const ms = ahora.getTime();
      const habito = personaId ? (await deps.costumbresDe?.(mundoDe(uid), personaId, ms).catch(() => undefined))?.tiempoDeRespuestaS : undefined;
      const ia = personaId ? await respuestaDeCharla(deps, uid, personaId, cmd.canalId, cmd.texto, idempotencia) : null;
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
            const p = planificarMensaje(n, personaId, ms, habito);
            // Si contestó la persona (con IA), su texto sale con los tiempos del motor y el motor valida lo que propone. Si no, queda sin respuesta.
            const texto = ia ? ia.texto : null;
            const validadas = ia?.gasto ? aplicarPropuestas({ ...n, azar: p.azar }, personaId, [{ tipo: 'gastar', monto: ia.gasto.monto, concepto: ia.gasto.concepto }]) : null;
            const ruta = `empresas/${EMPRESA_DEL_JUGADOR}/canales/${cmd.canalId}/mensajes`;
            const base = { demoraMs: p.plan.demoraMs, marcasDeTiempo: ['visibleDesde'] };
            const mio = { de: 'jugador', texto: cmd.texto, txMs: p.plan.txMs, rxMs: p.plan.rxMs, ackMs: p.plan.ackMs, demoraMs: base.demoraMs, visibleDesde: p.plan.txMs };
            const suyo = texto === null ? null : { de: 'persona', texto, txMs: p.plan.respuesta.envioMs, rxMs: p.plan.respuesta.llegadaMs, ackMs: p.plan.respuesta.llegadaMs, demoraMs: base.demoraMs, visibleDesde: p.plan.respuesta.llegadaMs };
            const respuesta: RespuestaComando = { tipo: 'mensaje-enviado', mensajeId: idempotencia, demoraMs: p.plan.demoraMs, txMs: p.plan.txMs, rxMs: p.plan.rxMs, ackMs: p.plan.ackMs };
            return {
              nucleo: validadas ? validadas.nucleo : { ...n, azar: p.azar },
              respuesta,
              anexos: [
                ...(ia ? [{ datos: { tipo: 'uso-ia', enMs: ms, personaId, aplicadas: aJson(validadas?.aplicadas ?? []), rechazadas: aJson(validadas?.rechazadas ?? []) } }] : []),
                { ruta: `${ruta}/${idempotencia}`, datos: mio, marcasDeTiempo: base.marcasDeTiempo },
                ...(suyo ? [{ ruta: `${ruta}/${idempotencia}-r`, datos: suyo, marcasDeTiempo: base.marcasDeTiempo }] : []),
              ],
              // La respuesta se avisa cuando llega (demora de señal), si para entonces la persona no la vio.
              salida: texto === null ? [] : [itemParaAvisar('mensaje-de-persona', { canalId: cmd.canalId, nombre: persona.nombre, texto: recortar(texto) }, ms, ms, p.plan.respuesta.llegadaMs)],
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
    case 'pedirInforme': {
      const mundoId = mundoDe(uid);
      const leido = await deps.repositorio.transaccion(mundoId, async (tx) => ({ comando: await tx.leerComando(idempotencia), nucleo: await tx.leerNucleo() }));
      if (!leido.nucleo) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
      const nucleoLeido = migrar(leido.nucleo.guardado);
      let hechos: HechosDelInforme;
      try {
        const entrevista = await deps.entrevistaDe?.(mundoId, cmd.candidatoId).catch(() => null);
        hechos = hechosDelInforme(nucleoLeido, EMPRESA_DEL_JUGADOR, cmd.candidatoId, RRHH_DEL_JUGADOR.id, entrevista ?? null);
      } catch (e) {
        throw new ErrorDeComando('pedido-invalido', (e as Error).message);
      }
      const yaTiene = nucleoLeido.mundo.personas[cmd.candidatoId]?.candidatura?.informe;
      // Si ya hay informe (o el comando ya se procesó) no se gasta IA.
      const ia = yaTiene || leido.comando ? null : await informeDeRRHH(deps, uid, RRHH_DEL_JUGADOR.id, hechos, idempotencia);
      const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
        mundoId,
        idempotencia,
        ahoraMs: ahora.getTime(),
        operacion: (n) => {
          const existente = n.mundo.personas[cmd.candidatoId]?.candidatura?.informe;
          const texto = existente ?? ia?.texto ?? informeBase(hechos);
          const respuesta: RespuestaComando = { tipo: 'informe', candidatoId: cmd.candidatoId, texto };
          const anexos = ia && !existente ? [{ datos: { tipo: 'uso-ia', enMs: ahora.getTime(), tarea: 'informe' } }] : [];
          return { nucleo: guardarInforme(n, cmd.candidatoId, texto), respuesta, anexos };
        },
      });
      return r.respuesta as RespuestaComando;
    }
    case 'decidir': {
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ahora.getTime(),
          operacion: (n) => {
            try {
              const d = decidir(n, cmd.decisionId, cmd.opcionId);
              const anexos = d.resultado.movimientos.length ? [{ datos: { tipo: 'movimientos', empresaId: EMPRESA_DEL_JUGADOR, enMs: ahora.getTime(), movimientos: aJson(d.resultado.movimientos) } }] : [];
              return { nucleo: d.nucleo, respuesta: { tipo: 'decidido', decisionId: cmd.decisionId, salioMal: d.resultado.salioMal, texto: d.resultado.texto } satisfies RespuestaComando, anexos };
            } catch (e) {
              if (e instanceof DecisionInvalida) throw new ErrorDeComando('pedido-invalido', e.message);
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
    case 'aceptarPedido': {
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ahora.getTime(),
          operacion: (n) => {
            try {
              const enInduccion = n.mundo.fase === 'induccion';
              const a = aceptarPedido(n, EMPRESA_DEL_JUGADOR, cmd.pedidoId, cmd.activoId, cmd.pilotoId, ahora.getTime());
              // El gancho de la primera sesión: el piloto avisa que despegó y cuánto falta.
              const pilotoDelViaje = a.nucleo.mundo.activos[cmd.activoId]?.pilotoId ?? cmd.pilotoId;
              const anexos = enInduccion ? [mensajeDePersona(`c-${pilotoDelViaje}`, `gancho-${cmd.pedidoId}`, textoDelGancho(a.llegadaMs - ahora.getTime()), ahora.getTime(), 20_000)] : [];
              return { nucleo: a.nucleo, respuesta: { tipo: 'pedido-aceptado', pedidoId: cmd.pedidoId, llegadaMs: a.llegadaMs } satisfies RespuestaComando, anexos };
            } catch (e) {
              if (e instanceof PedidoInvalido) throw new ErrorDeComando('pedido-invalido', e.message);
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
    case 'contratar':
    case 'descartarCandidato':
    case 'despedir': {
      try {
        const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
          mundoId: mundoDe(uid),
          idempotencia,
          ahoraMs: ahora.getTime(),
          operacion: (n) => {
            try {
              if (cmd.tipo === 'contratar') {
                const c = contratar(n, EMPRESA_DEL_JUGADOR, cmd.candidatoId);
                return { nucleo: c.nucleo, respuesta: { tipo: 'contratado', personaId: cmd.candidatoId, sueldo: c.sueldo } satisfies RespuestaComando };
              }
              if (cmd.tipo === 'descartarCandidato') {
                return { nucleo: descartarCandidato(n, EMPRESA_DEL_JUGADOR, cmd.candidatoId), respuesta: { tipo: 'candidato-descartado', personaId: cmd.candidatoId } satisfies RespuestaComando };
              }
              const d = despedir(n, EMPRESA_DEL_JUGADOR, cmd.personaId);
              const anexos = d.movimientos.length ? [{ datos: { tipo: 'movimientos', empresaId: EMPRESA_DEL_JUGADOR, enMs: ahora.getTime(), movimientos: aJson(d.movimientos) } }] : [];
              return { nucleo: d.nucleo, respuesta: { tipo: 'despedido', personaId: cmd.personaId, indemnizacion: d.indemnizacion } satisfies RespuestaComando, anexos };
            } catch (e) {
              if (e instanceof PersonalInvalido) throw new ErrorDeComando('pedido-invalido', e.message);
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
      const ia = await ecosistemaDeIA(deps, uid, cmd.nombreEmpresa, cmd.rubro);
      const plantilla = await plantillaDelRubro(deps, uid, cmd.nombreEmpresa, cmd.rubro);
      const r = await crearEnUnidad(deps.repositorio, deps.huella, {
        mundoId,
        anexos: [
          { ruta: `empresas/${EMPRESA_DEL_JUGADOR}/plantilla/actual`, datos: aJson(plantilla) as { [k: string]: Json } },
          // Primera sesión: Marina se presenta con su propio mensaje.
          ...((cmd.induccion ?? true) ? [mensajeDePersona(`c-${RRHH_DEL_JUGADOR.id}`, 'bienvenida-rrhh', TEXTO_DE_BIENVENIDA, ahora.getTime(), 10_000)] : []),
        ],
        idempotencia,
        ahoraMs: ahora.getTime(),
        miembros: [uid],
        nucleo: crearPartida({
          semilla: semillaDe(deps.huella, idempotencia),
          ahoraMs: ahora.getTime(),
          duenoUid: uid,
          nombreEmpresa: cmd.nombreEmpresa,
          rubro: cmd.rubro,
          induccion: cmd.induccion ?? true,
          ...(ia ? { ecosistema: ia.eco } : {}),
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
