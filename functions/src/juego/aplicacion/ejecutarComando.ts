import { PedidoComando, type PlantillaDeRubro, type RespuestaComando, mundoDe } from '@light-delay/modelo';
import { AvisoInvalido, NOMBRE_PENDIENTE, type Criterios, type ResultadoDeDecision, type Nucleo, agendarDespertadorPropio, DecisionInvalida, normalizarEcosistema, type Ecosistema, decidir, EMPRESA_DEL_JUGADOR, PedidoInvalido, PersonalInvalido, aceptarPedido, contratar, descartarCandidato, despedir, type HechosDelInforme, type Json, RRHH_DEL_JUGADOR, guardarInforme, hechosDelInforme, informeBase, publicarAviso, aplicarPropuestas, crearPartida, migrar, personaDeCanal, planificarMensaje, aQuienLeToca, empresaDeCanal, noLeidosDelCanal, marcarLeidoCanal, llegadaEntre, planificarContestacion, demoraSenialSegundos, UBICACION_DEL_JUGADOR, type MensajeDelEquipo } from '@light-delay/motor';
import { MAX_DESPERTADOS_POR_MENSAJE_DE_CANAL, MAX_MENSAJES_SIN_LEER_POR_DESPERTAR, MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL, MAX_RONDAS_ENTRE_MIEMBROS_POR_MENSAJE_DE_CANAL } from '@light-delay/contrato';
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
import { catalogoDeCharla, duenoDeCharla, FUNCION_GASTAR, INSTRUCCIONES_DE_CHARLA, INSTRUCCIONES_DE_BIENVENIDA, INSTRUCCIONES_DE_INFORME, novedadesDeBienvenida, novedadesDeInforme, MEMORIA_PERMITIDA, novedadesDeCharla, situacionDeLaEmpresa } from './charla.js';
import { anexosDeEventos } from './eventos.js';
import { EsquemaPlantilla, FORMATO_PLANTILLA, SISTEMA_PLANTILLA, usuarioParaPlantilla, EsquemaEcosistema, FORMATO_ECOSISTEMA, SISTEMA_ECOSISTEMA, usuarioParaEcosistema, } from './contextoIA.js';
import { MundoInexistente, crearEnUnidad, ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type CodigoDeError = 'no-autenticado' | 'pedido-invalido' | 'sin-partida' | 'no-permitido';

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
  /** Lo que el dueño le pidió a una persona sobre cómo decidir (por ejemplo hasta cuánto acepta sin consultar). Sin esto, no hay criterios. */
  criteriosDe?: (mundoId: string, personaId: string, ahoraMs: number) => Promise<Criterios>;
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
  /** Solo en cuentas de prueba: suma `ms` al desfase del reloj del mundo y devuelve el desfase total. Sin esto (o con otra cuenta) el comando se niega. */
  pruebas?: { adelantarReloj(uid: string, ms: number): Promise<number> };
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
  /** Lo que la persona decidió hacer con una de las funciones del juego (aceptar un pedido, publicar un aviso…): lo aplica el motor, que valida. */
  readonly hacer?: (n: Nucleo) => ResultadoDeDecision;
  readonly gasto?: { readonly monto: number; readonly concepto: string };
  /** Cuándo pidió que lo despierten (se lo acepta o rechaza el calendario). */
  readonly despertarEnMs?: number;
}

/** Cuando el mensaje que despierta a la persona no es del jefe sino de un compañero que la nombró. */
interface DesdeUnCompanero {
  readonly deId: string;
  readonly deNombre: string;
  readonly escritoMs: number;
  /** Cuándo le llegó a ella (la luz tarda según dónde está cada uno). */
  readonly recibidoMs: number;
  /** Lo que se escribió en esta misma tanda y todavía no está guardado en el canal. */
  readonly enLaTanda: readonly MensajeDelEquipo[];
}

/** Despierta a la persona (fuera de toda transacción) para que conteste. Sin despertador, sin cupo, con falla o sin mensaje, devuelve `null` y la persona no contesta. */
/**
 * Si el miembro pidió que lo despierten más tarde (se puso un reloj), el calendario decide si lo acepta (a futuro, dentro del
 * adelanto máximo, con lugar y separado de los otros). Lo que dijo queda anotado en el despertador para que se acuerde de qué prometió.
 */
function conDespertadorPropio(nucleo: Nucleo, personaId: string, enMs: number | undefined, texto: string, ahoraMs: number): Nucleo {
  const persona = nucleo.mundo.personas[personaId];
  if (enMs === undefined || !persona?.empresaId) return nucleo;
  return agendarDespertadorPropio(nucleo, personaId, persona.empresaId, enMs, ahoraMs, ahoraMs, texto).nucleo;
}

async function respuestaDeCharla(deps: Dependencias, uid: string, personaId: string, canalId: string, texto: string, idempotencia: string, opciones: { readonly claveDelProveedor?: string; readonly enCanalDeEmpresa?: boolean; readonly alLeer?: () => void; readonly desde?: DesdeUnCompanero } = {}): Promise<RespuestaDeCharla | null> {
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
    const desde = opciones.desde;
    const ahoraMs = desde ? desde.recibidoMs : deps.reloj.ahora().getTime();
    const escritoMs = desde ? desde.escritoMs : ahoraMs;
    const recibidoMs = desde ? desde.recibidoMs : ahoraMs + Math.round(demoraSenialSegundos(UBICACION_DEL_JUGADOR, persona.ubicacion, ahoraMs) * 1000);
    const delEquipo: MensajeDelEquipo[] = opciones.enCanalDeEmpresa
      ? previo.recientes.flatMap((m) => {
          if (m.txMs === undefined) return [];
          if (m.de === 'jugador') return [{ deId: 'jugador', deNombre: 'Jefe', texto: m.texto, txMs: m.txMs }];
          return m.deId && m.deNombre ? [{ deId: m.deId, deNombre: m.deNombre, texto: m.texto, txMs: m.txMs }] : [];
        })
      : [];
    // Lo escrito en esta misma tanda cuenta como del canal; el mensaje que la despierta no se repite como "sin leer".
    const delCanal = [...delEquipo, ...(desde?.enLaTanda ?? [])].filter((m) => !(desde && m.deId === desde.deId && m.txMs === desde.escritoMs && m.texto === texto));
    const contexto = {
      escritoMs,
      recibidoMs,
      ...(desde ? { deCompanero: desde.deNombre } : {}),
      ...(opciones.enCanalDeEmpresa ? { canalDeEmpresa: { noLeidos: noLeidosDelCanal(nucleo, personaId, delCanal, recibidoMs, MAX_MENSAJES_SIN_LEER_POR_DESPERTAR) } } : {}),
    };
    const situacion = persona.empresaId ? situacionDeLaEmpresa(nucleo, persona.empresaId, ahoraMs) : undefined;
    const entrada = {
      identidad: { clienteId: 'light-delay', mundoId: mundoDe(uid) },
      personaId,
      duenoId: duenoDeCharla,
      idempotencia: `charla-${opciones.claveDelProveedor ?? idempotencia}`.slice(0, 64),
      ahoraMs,
      motivo: desde ? { tipo: 'mensaje-de-canal' as const, origen: 'tercero' as const } : { tipo: 'mensaje-del-dueno' as const, origen: 'dueno' as const },
      novedades: novedadesDeCharla(nucleo, personaId, texto, previo.recientes, contexto, situacion),
      rol: persona.puesto,
      catalogo: [...catalogoDeCharla(persona.puesto), ...(situacion?.catalogo ?? [])],
      memoriaPermitida: { criterio: [...MEMORIA_PERMITIDA.criterio], costumbre: [...MEMORIA_PERMITIDA.costumbre] },
      instruccionesDelJuego: INSTRUCCIONES_DE_CHARLA,
    };
    const r = await conCupo(deps, uid, personaId, () => deps.despertador!.despertar(entrada));
    if (r) opciones.alLeer?.(); // la persona se despertó de verdad (aunque elija no escribir): leyó lo que le llegó
    const mensaje = r?.mensaje?.texto;
    if (!r || !mensaje) return null;
    const g = r.accion?.funcion === FUNCION_GASTAR ? r.accion.argumentos : undefined;
    const monto = g ? Number(g['monto']) : NaN;
    const criterios: Criterios = (await deps.criteriosDe?.(mundoDe(uid), personaId, ahoraMs).catch(() => undefined)) ?? {};
    const hacer = situacion?.aplicar(r, personaId, ahoraMs, criterios) ?? undefined;
    return { texto: mensaje, ...(hacer ? { hacer } : {}), ...(r.pideDespertarEnMs !== undefined ? { despertarEnMs: r.pideDespertarEnMs } : {}), ...(g && Number.isFinite(monto) ? { gasto: { monto, concepto: String(g['concepto'] ?? 'gasto').slice(0, 80) } } : {}) };
  } catch {
    return null;
  }
}

/**
 * Un mensaje del dueño en el canal de la empresa: lo leen todos los miembros, cada uno cuando le llega la señal (según dónde
 * está). Se despierta a quienes les toca (los nombra o nombra su puesto) y cada uno decide si contesta. Si en su respuesta
 * nombra a un compañero, a ese compañero también le toca (así se comunican entre ellos), cuando le llega la señal de quien
 * escribió. Hay topes: rondas entre miembros, despertados por mensaje, y cada uno se despierta una sola vez por mensaje.
 */
async function enviarAlCanalDeEmpresa(deps: Dependencias, uid: string, empresaId: string, canalId: string, texto: string, idempotencia: string, ms: number): Promise<RespuestaComando> {
  if (empresaId !== EMPRESA_DEL_JUGADOR) throw new ErrorDeComando('pedido-invalido', 'Ese canal no existe.');
  const mundoId = mundoDe(uid);
  const previo = await deps.repositorio.transaccion(mundoId, async (tx) => ({ comando: await tx.leerComando(idempotencia), nucleo: await tx.leerNucleo() }));
  if (!previo.nucleo) throw new ErrorDeComando('sin-partida', 'Todavía no creaste tu empresa.');
  const leido = migrar(previo.nucleo.guardado);
  const miembros = Object.values(leido.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura);
  if (miembros.length === 0) throw new ErrorDeComando('pedido-invalido', 'Ese canal no existe.');

  // Cuándo le llega mi mensaje a cada uno y, si contesta, cuándo sale su respuesta (su hábito, o un tiempo sorteado).
  const habitos = new Map<string, number | undefined>();
  await Promise.all(miembros.map(async (p) => habitos.set(p.id, (await deps.costumbresDe?.(mundoId, p.id, ms).catch(() => undefined))?.tiempoDeRespuestaS)));
  let sorteo = leido;
  const planes = new Map<string, ReturnType<typeof planificarMensaje>['plan']>();
  for (const m of miembros) {
    const p = planificarMensaje(sorteo, m.id, ms, habitos.get(m.id));
    sorteo = { ...sorteo, azar: p.azar };
    planes.set(m.id, p.plan);
  }

  interface Contestacion { readonly personaId: string; readonly nombre: string; readonly texto: string; readonly gasto?: { monto: number; concepto: string }; readonly hacer?: (n: Nucleo) => ResultadoDeDecision; readonly despertarEnMs?: number; readonly recibidoMs: number; readonly envioMs: number; readonly llegadaAlJefeMs: number; readonly demoraAlJefeMs: number }
  const contestaciones: Contestacion[] = [];
  const despertados = new Set<string>();
  /** Quiénes leyeron de verdad (hasta cuándo): si la IA falló o no hubo cupo, no leyeron nada y lo no leído les sigue esperando. */
  const leyeron = new Map<string, number>();
  const enLaTanda: MensajeDelEquipo[] = [];
  type Turno = { readonly id: string; readonly recibidoMs: number; readonly desde?: DesdeUnCompanero; readonly texto: string };
  let turnos: Turno[] = previo.comando ? [] : aQuienLeToca(leido, empresaId, texto, MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL).map((id) => ({ id, recibidoMs: planes.get(id)!.rxMs, texto }));
  for (let ronda = 0; turnos.length > 0 && ronda <= MAX_RONDAS_ENTRE_MIEMBROS_POR_MENSAJE_DE_CANAL; ronda++) {
    turnos = turnos.slice(0, MAX_DESPERTADOS_POR_MENSAJE_DE_CANAL - despertados.size);
    for (const t of turnos) despertados.add(t.id);
    const tanda = [...enLaTanda];
    const resultados = await Promise.all(
      turnos.map((t) => respuestaDeCharla(deps, uid, t.id, canalId, t.texto, idempotencia, { claveDelProveedor: `${idempotencia}-${t.id}`, enCanalDeEmpresa: true, alLeer: () => leyeron.set(t.id, t.recibidoMs), ...(t.desde ? { desde: { ...t.desde, enLaTanda: tanda } } : {}) })),
    );
    const siguientes: Turno[] = [];
    turnos.forEach((t, i) => {
      const r = resultados[i];
      if (!r) return;
      const m = leido.mundo.personas[t.id]!;
      // La primera ronda sale con la hora ya planificada; las siguientes, desde cuando le llegó el mensaje del compañero.
      const plan = t.desde ? planificarContestacion(sorteo, t.id, t.recibidoMs, habitos.get(t.id)) : undefined;
      if (plan) sorteo = { ...sorteo, azar: plan.azar };
      const p0 = planes.get(t.id)!;
      const envioMs = plan ? plan.envioMs : p0.respuesta.envioMs;
      const llegadaAlJefeMs = plan ? plan.llegadaAlJefeMs : p0.respuesta.llegadaMs;
      contestaciones.push({ personaId: t.id, nombre: m.nombre, texto: r.texto, ...(r.gasto ? { gasto: r.gasto } : {}), ...(r.hacer ? { hacer: r.hacer } : {}), ...(r.despertarEnMs !== undefined ? { despertarEnMs: r.despertarEnMs } : {}), recibidoMs: t.recibidoMs, envioMs, llegadaAlJefeMs, demoraAlJefeMs: llegadaAlJefeMs - envioMs });
      enLaTanda.push({ deId: t.id, deNombre: m.nombre, texto: r.texto, txMs: envioMs });
      if (ronda < MAX_RONDAS_ENTRE_MIEMBROS_POR_MENSAJE_DE_CANAL) {
        for (const otro of aQuienLeToca(leido, empresaId, r.texto, MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL)) {
          if (otro === t.id || despertados.has(otro) || siguientes.some((s) => s.id === otro)) continue;
          siguientes.push({ id: otro, recibidoMs: llegadaEntre(sorteo, t.id, otro, envioMs), texto: r.texto, desde: { deId: t.id, deNombre: m.nombre, escritoMs: envioMs, recibidoMs: llegadaEntre(sorteo, t.id, otro, envioMs), enLaTanda: [] } });
        }
      }
    });
    turnos = siguientes;
  }

  try {
    const r = await ejecutarEnUnidad(deps.repositorio, deps.huella, {
      mundoId,
      idempotencia,
      ahoraMs: ms,
      operacion: (n) => {
        let nucleo = { ...n, azar: sorteo.azar };
        // Los que se despertaron leyeron todo lo que les había llegado hasta que les llegó el mensaje que los despertó.
        nucleo = marcarLeidoCanal(nucleo, leyeron);
        // Mi mensaje llega a cada uno a su hora; la confirmación completa es cuando volvió la del último.
        const demoraMs = Math.max(...[...planes.values()].map((p) => p.demoraMs));
        const rxMs = Math.max(...[...planes.values()].map((p) => p.rxMs));
        const ackMs = Math.max(...[...planes.values()].map((p) => p.ackMs));
        const ruta = `empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes`;
        const marcas = ['visibleDesde'];
        const anexos: Anexo[] = [{ ruta: `${ruta}/${idempotencia}`, datos: { de: 'jugador', texto, txMs: ms, rxMs, ackMs, demoraMs, visibleDesde: ms }, marcasDeTiempo: marcas }];
        const salida: ReturnType<typeof itemParaAvisar>[] = [];
        const eventosDeLoHecho: Anexo[] = [];
        for (const c of contestaciones) {
          const validadas = c.gasto ? aplicarPropuestas(nucleo, c.personaId, [{ tipo: 'gastar', monto: c.gasto.monto, concepto: c.gasto.concepto }]) : null;
          if (validadas) nucleo = validadas.nucleo;
          const hecha = c.hacer?.(nucleo);
          if (hecha?.aplicada) {
            nucleo = hecha.nucleo;
            eventosDeLoHecho.push(...anexosDeEventos(hecha.salidas, ms, nucleo)); // lo que hizo sobre el mundo es un hecho y queda en el registro
          }
          nucleo = conDespertadorPropio(nucleo, c.personaId, c.despertarEnMs, c.texto, ms);
          anexos.push({ datos: { tipo: 'uso-ia', enMs: ms, personaId: c.personaId, aplicadas: aJson(validadas?.aplicadas ?? []), rechazadas: aJson(validadas?.rechazadas ?? []) } });
          anexos.push({ ruta: `${ruta}/${idempotencia}-r-${c.personaId}`, datos: { de: 'persona', deId: c.personaId, deNombre: c.nombre, texto: c.texto, txMs: c.envioMs, rxMs: c.llegadaAlJefeMs, ackMs: c.llegadaAlJefeMs, demoraMs: c.demoraAlJefeMs, visibleDesde: c.llegadaAlJefeMs }, marcasDeTiempo: marcas });
          salida.push(itemParaAvisar('mensaje-de-persona', { canalId, nombre: c.nombre, texto: recortar(c.texto) }, ms, ms, c.llegadaAlJefeMs));
        }
        const respuesta: RespuestaComando = { tipo: 'mensaje-enviado', mensajeId: idempotencia, demoraMs, txMs: ms, rxMs, ackMs };
        return { nucleo, respuesta, anexos: [...anexos, ...eventosDeLoHecho], salida, ...(eventosDeLoHecho.length ? { eventosNuevos: true } : {}) };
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

/**
 * El miembro de RRHH, recién nacido del motor de miembros, se presenta con sus palabras (primera conversación de la inducción).
 * Sin texto fijo: si no hay proveedor, no hay cupo, todavía no nació o falla, no hay mensaje y la pantalla de inicio guía igual.
 */
async function bienvenidaDeRRHH(deps: Dependencias, uid: string, idempotencia: string, ahoraMs: number, nombreEmpresa: string, rubro: string): Promise<void> {
  const despertador = deps.despertador;
  if (!despertador) return;
  const mundoId = mundoDe(uid);
  const clave = `bienvenida-${idempotencia}`.slice(0, 64);
  try {
    const leido = await deps.repositorio.transaccion(mundoId, async (tx) => ({ comando: await tx.leerComando(clave), guardado: (await tx.leerNucleo())?.guardado }));
    if (leido.comando || !leido.guardado) return;
    const rrhh = migrar(leido.guardado).mundo.personas[RRHH_DEL_JUGADOR.id];
    if (!rrhh || rrhh.nombre === NOMBRE_PENDIENTE) return; // todavía no nació: se presentará cuando el jefe le escriba
    const entrada = {
      identidad: { clienteId: 'light-delay', mundoId },
      personaId: RRHH_DEL_JUGADOR.id,
      duenoId: duenoDeCharla,
      idempotencia: clave,
      ahoraMs,
      motivo: { tipo: 'mensaje-del-dueno' as const, origen: 'dueno' as const },
      novedades: novedadesDeBienvenida(nombreEmpresa, rubro),
      rol: rrhh.puesto,
      catalogo: [],
      instruccionesDelJuego: INSTRUCCIONES_DE_BIENVENIDA,
    };
    const r = await conCupo(deps, uid, RRHH_DEL_JUGADOR.id, () => despertador.despertar(entrada));
    const texto = r?.mensaje?.texto?.trim();
    if (!texto) return;
    await ejecutarEnUnidad(deps.repositorio, deps.huella, {
      mundoId,
      idempotencia: clave,
      ahoraMs,
      operacion: (n) => ({ nucleo: n, respuesta: { tipo: 'partida-creada', mundoId } satisfies RespuestaComando, anexos: [mensajeDePersona(`c-${RRHH_DEL_JUGADOR.id}`, 'bienvenida-rrhh', texto, ahoraMs, 10_000), { datos: { tipo: 'uso-ia', enMs: ahoraMs, tarea: 'bienvenida' } }] }),
    });
  } catch {
    // La bienvenida es un agregado: si algo falla, la partida ya está creada y la pantalla de inicio guía igual.
  }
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
    case 'adelantarReloj': {
      if (!deps.pruebas) throw new ErrorDeComando('no-permitido', 'Esta cuenta no puede adelantar el reloj.');
      const desfaseMs = await deps.pruebas.adelantarReloj(uid, cmd.minutos * 60_000);
      return { tipo: 'reloj-adelantado', desfaseMs };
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
            const hecha = ia?.hacer?.(validadas ? validadas.nucleo : { ...n, azar: p.azar });
            const base0 = hecha?.aplicada ? hecha.nucleo : validadas ? validadas.nucleo : { ...n, azar: p.azar };
            const eventosDeLoHecho = hecha?.aplicada ? anexosDeEventos(hecha.salidas, ms, base0) : []; // lo que hizo sobre el mundo es un hecho y queda en el registro
            return {
              nucleo: conDespertadorPropio(base0, personaId, ia?.despertarEnMs, texto ?? '', ms),
              ...(eventosDeLoHecho.length ? { eventosNuevos: true } : {}),
              respuesta,
              anexos: [
                ...(ia ? [{ datos: { tipo: 'uso-ia', enMs: ms, personaId, aplicadas: aJson(validadas?.aplicadas ?? []), rechazadas: aJson(validadas?.rechazadas ?? []) } }] : []),
                { ruta: `${ruta}/${idempotencia}`, datos: mio, marcasDeTiempo: base.marcasDeTiempo },
                ...(suyo ? [{ ruta: `${ruta}/${idempotencia}-r`, datos: suyo, marcasDeTiempo: base.marcasDeTiempo }] : []),
                ...eventosDeLoHecho,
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
                const c = contratar(n, EMPRESA_DEL_JUGADOR, cmd.candidatoId, ahora.getTime());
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
      if (cmd.induccion ?? true) await bienvenidaDeRRHH(deps, uid, idempotencia, ahora.getTime(), cmd.nombreEmpresa, cmd.rubro);
      return r.respuesta as RespuestaComando;
    }
    default: {
      const inalcanzable: never = cmd;
      throw new ErrorDeComando('pedido-invalido', `Comando desconocido: ${JSON.stringify(inalcanzable)}`);
    }
  }
}
