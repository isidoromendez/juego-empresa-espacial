/**
 * Política de avisos push: pocos, que valgan la pena y juntos. Avisa todo lo importante que la persona todavía
 * no vio (decisiones, mensajes de su gente, candidatos, pedidos, caja baja). Todo lo que hay para avisar espera
 * en una cola por mundo y sale en UNA sola notificación con varias novedades; hay un tope por día, un intervalo
 * mínimo entre notificaciones y un horario de silencio, y lo que no sale por eso queda en la cola para la
 * próxima oportunidad (nada se pierde). Todos los números son propuestas.
 */
import { mundoDe } from '@light-delay/modelo';
import { type Json, emergenciaFrenadaPorMotivo, ordenDePrioridad, prioridadDe } from '@light-delay/motor';
import type { AvisoPush, BandejaDeSalida, Dispositivo, ItemDeSalida, Notificador, RegistroDeAvisos } from '../puertos/avisos.js';

export const TOPE_DE_AVISOS_POR_DIA = 5;
/** Entre una notificación y la siguiente pasa al menos esto; lo que llega en el medio se junta en la próxima (propuesta). */
/** Frenos de las emergencias (Isidoro, 18/12/2026): como mucho 3 por día y una cada 30 minutos; lo que pase baja a "urgente". */
export const TOPE_DE_EMERGENCIAS_POR_DIA = 3;
export const INTERVALO_ENTRE_EMERGENCIAS_MS = 30 * 60_000;
export const INTERVALO_ENTRE_AVISOS_MS = 15 * 60_000;
/** Silencio de 23:00 a 08:00 en la hora de la persona. */
export const SILENCIO_DESDE_HORA = 23;
export const SILENCIO_HASTA_HORA = 8;
export const ZONA_POR_DEFECTO = 'America/Argentina/Buenos_Aires';

/** Los tipos de la bandeja de salida que terminan en un aviso. El resto (movimientos, resúmenes, naves que vuelven) es historia. */
export const TIPOS_QUE_AVISAN: ReadonlySet<string> = new Set(['decision-nueva', 'caja-baja', 'mensaje-de-persona', 'candidato-nuevo', 'pedido-nuevo', 'pedido-entregado', 'consulta-de-miembro']);

export type ResultadoDeCola = 'sin-pendientes' | 'enviado' | 'silencio' | 'tope' | 'espera' | 'sin-dispositivos' | 'no-avisa' | 'visto' | 'fallo-fcm';

/** Un ítem de la bandeja de salida listo para la cola de avisos (`despachado: false` es lo que la cola busca). */
export function itemParaAvisar(tipo: string, datos: Json, enMs: number, creadoEn: number, avisarDesdeMs: number): Json {
  return { tipo, enMs, datos, estado: 'pendiente', intentos: 0, creadoEn, despachado: false, avisarDesdeMs };
}

/** Un recorte del texto de un mensaje para el aviso. */
export const recortar = (t: string, max = 110): string => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

interface Novedad {
  readonly titulo: string;
  readonly texto: string;
  /** Línea corta para cuando hay varias novedades juntas. */
  readonly linea: string;
  readonly enlace: string;
}

/** Texto de plantilla (sin IA) de lo que se avisa; `null` si ese tipo no genera aviso. */
export function novedadDeItem(item: Pick<ItemDeSalida, 'tipo' | 'datos'>): Novedad | null {
  if (prioridadDe(item.tipo, item.datos) === 'informativo') return null; // lo informativo no suena: espera en el parte, en Hoy
  const d = item.datos ?? {};
  switch (item.tipo) {
    case 'decision-nueva': {
      const t = String(d['titulo'] ?? 'Hay algo para resolver');
      return { titulo: 'Decisión pendiente', texto: `${t}. Tenés unas horas para responder.`, linea: `Decisión: ${t}`, enlace: '/?pestana=hoy' };
    }
    case 'caja-baja':
      return { titulo: 'Caja baja', texto: 'La caja de tu empresa está por debajo de lo que necesitás para el mes.', linea: 'Caja baja', enlace: '/?pestana=operaciones' };
    case 'mensaje-de-persona': {
      const quien = typeof d['nombre'] === 'string' && d['nombre'] ? d['nombre'] : 'Alguien de tu gente';
      const texto = typeof d['texto'] === 'string' ? recortar(d['texto']) : 'Te escribió.';
      return { titulo: `${quien} te escribió`, texto, linea: `${quien} te escribió`, enlace: '/?pestana=canales' };
    }
    case 'candidato-nuevo':
      return { titulo: 'Candidato nuevo', texto: 'Llegó un candidato para tu aviso. Tu equipo te va a contar por el chat.', linea: 'Candidato nuevo', enlace: '/?pestana=canales' };
    case 'pedido-nuevo':
      return { titulo: 'Pedido nuevo', texto: 'Entró un pedido para tu empresa.', linea: 'Pedido nuevo', enlace: '/?pestana=operaciones' };
    case 'pedido-entregado':
      return { titulo: 'Pedido entregado', texto: 'Tu nave entregó el pedido y el cliente pagó.', linea: 'Pedido entregado', enlace: '/?pestana=operaciones' };
    case 'consulta-de-miembro': {
      const quien = typeof d['nombre'] === 'string' && d['nombre'] ? d['nombre'] : 'Alguien de tu equipo';
      const sobre = d['motivo'] === 'nave' ? 'una nave que espera en la Luna' : 'un pedido';
      return { titulo: `${quien} te consulta`, texto: `${quien} quiere saber qué hacer con ${sobre}.`, linea: `${quien} te consulta`, enlace: '/?pestana=operaciones' };
    }
    default:
      return null;
  }
}

/**
 * Una sola notificación con todo lo que esperaba. Con una novedad es esa novedad; con varias, un resumen corto
 * (repetidas juntas: "Candidato nuevo ×3"). La etiqueta es única para que una notificación no tape a la anterior.
 */
export function avisoDeLote(items: readonly Pick<ItemDeSalida, 'tipo' | 'datos'>[], ahoraMs: number): AvisoPush {
  const novedades = [...items]
    .sort((a, b) => ordenDePrioridad(prioridadDe(a.tipo, a.datos)) - ordenDePrioridad(prioridadDe(b.tipo, b.datos)))
    .flatMap((i) => {
      const n = novedadDeItem(i);
      return n ? [n] : [];
    });
  const etiqueta = `aviso-${ahoraMs}`;
  const primera = novedades[0]!;
  if (novedades.length === 1) return { titulo: primera.titulo, texto: primera.texto, etiqueta, enlace: primera.enlace };
  const cuentas = new Map<string, number>();
  for (const n of novedades) cuentas.set(n.linea, (cuentas.get(n.linea) ?? 0) + 1);
  const lineas = [...cuentas].map(([l, c]) => (c > 1 ? `${l} ×${c}` : l));
  const MAXIMO = 4;
  const texto = lineas.length > MAXIMO ? `${lineas.slice(0, MAXIMO).join(' · ')} · y ${lineas.length - MAXIMO} más` : lineas.join(' · ');
  const mismoLugar = novedades.every((n) => n.enlace === primera.enlace);
  return { titulo: `${novedades.length} novedades en tu empresa`, texto, etiqueta, enlace: mismoLugar ? primera.enlace : '/?pestana=hoy' };
}

export function partesLocales(ms: number, zona: string): { hora: number; dia: string } {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: zona, hour: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const v = (t: string) => f.find((x) => x.type === t)!.value;
  return { hora: Number(v('hour')), dia: `${v('year')}-${v('month')}-${v('day')}` };
}

export const enSilencio = (hora: number): boolean => hora >= SILENCIO_DESDE_HORA || hora < SILENCIO_HASTA_HORA;

function zonaValida(z: string | null): string {
  if (!z) return ZONA_POR_DEFECTO;
  try {
    new Intl.DateTimeFormat('en', { timeZone: z });
    return z;
  } catch {
    return ZONA_POR_DEFECTO;
  }
}

export interface DependenciasDeAvisos {
  readonly registro: RegistroDeAvisos;
  readonly notificador: Notificador;
  readonly bandeja: BandejaDeSalida;
}

/**
 * Procesa la cola de avisos de un mundo: descarta lo que no avisa o que la persona ya vio, y con lo que queda
 * manda UNA notificación si corresponde (fuera del silencio, con cupo del día y pasado el intervalo). Si no
 * corresponde todavía, deja todo en la cola. Se llama cuando entra un ítem nuevo y en cada barrido periódico.
 */
export async function despacharCola(deps: DependenciasDeAvisos, mundoId: string, ahoraMs: number): Promise<{ readonly resultado: ResultadoDeCola; readonly items: number }> {
  const { bandeja, registro, notificador } = deps;
  const reclamados = await bandeja.reclamar(mundoId, ahoraMs);
  if (reclamados.length === 0) {
    await bandeja.cerrarColaSiVacia(mundoId);
    return { resultado: 'sin-pendientes', items: 0 };
  }
  const ids = (xs: readonly ItemDeSalida[]) => xs.map((x) => x.id);
  const terminar = async (xs: readonly ItemDeSalida[], resultado: ResultadoDeCola, detalle?: Record<string, unknown>) => {
    if (xs.length) await bandeja.cerrar(mundoId, ids(xs), resultado, detalle);
  };

  const uid = mundoId.startsWith('m-') ? mundoId.slice(2) : null;
  if (!uid || mundoDe(uid) !== mundoId) {
    await terminar(reclamados, 'no-avisa');
    await bandeja.cerrarColaSiVacia(mundoId);
    return { resultado: 'no-avisa', items: reclamados.length };
  }

  const sinAviso = reclamados.filter((i) => novedadDeItem(i) === null);
  await terminar(sinAviso, 'no-avisa');
  const conAviso = reclamados.filter((i) => novedadDeItem(i) !== null);

  // Lo que la persona ya vio (abrió la app después de que apareciera) no hace falta avisarlo.
  const apertura = await bandeja.ultimaAperturaMs(mundoId);
  const vistos = conAviso.filter((i) => i.avisarDesdeMs <= apertura);
  await terminar(vistos, 'visto');
  const pendientes = conAviso.filter((i) => i.avisarDesdeMs > apertura);
  if (pendientes.length === 0) {
    await bandeja.cerrarColaSiVacia(mundoId);
    return { resultado: vistos.length ? 'visto' : 'no-avisa', items: reclamados.length };
  }

  const dispositivos = await registro.dispositivos(uid);
  if (dispositivos.length === 0) {
    await terminar(pendientes, 'sin-dispositivos');
    await bandeja.cerrarColaSiVacia(mundoId);
    return { resultado: 'sin-dispositivos', items: pendientes.length };
  }

  // Las emergencias no esperan: salen ya, solas, sin mirar el silencio ni el tope del día (no cuentan en él). Pero tienen frenos:
  // solo valen por un motivo verdadero (lo mira `prioridadDe`: si no, ya viene como "urgente") y tienen su propio tope y su propio intervalo.
  const esEmergencia = (i: ItemDeSalida) => prioridadDe(i.tipo, i.datos) === 'emergencia';
  const frenadasPorMotivo = pendientes.filter((i) => emergenciaFrenadaPorMotivo(i.datos)).length;
  let emergencias = pendientes.filter(esEmergencia);
  let resto = pendientes.filter((i) => !esEmergencia(i));
  let frenadasPorTope = 0;
  if (emergencias.length > 0) {
    const reserva = await registro.reservarEmergencia(uid, partesLocales(ahoraMs, zonaValida(await registro.zonaHoraria(uid))).dia, ahoraMs, TOPE_DE_EMERGENCIAS_POR_DIA, INTERVALO_ENTRE_EMERGENCIAS_MS);
    if (reserva !== 'reservado') {
      frenadasPorTope = emergencias.length; // bajan a "urgente": siguen el camino normal (silencio, tope y intervalo comunes)
      resto = [...emergencias, ...resto];
      emergencias = [];
    }
  }
  const frenadas = frenadasPorMotivo + frenadasPorTope;
  if (frenadas > 0) console.warn(JSON.stringify({ emergenciaFrenada: { mundoId, porMotivo: frenadasPorMotivo, porTope: frenadasPorTope } }));
  let resultadoE: ResultadoDeCola = 'enviado';
  if (emergencias.length > 0) {
    const e = await notificador.enviar(
      dispositivos.map((x) => x.token),
      avisoDeLote(emergencias, ahoraMs),
    );
    const malosE = new Set(e.invalidos);
    for (const x of dispositivos) if (malosE.has(x.token)) await registro.quitar(uid, x.id);
    resultadoE = e.aceptados > 0 ? 'enviado' : 'fallo-fcm';
    await terminar(emergencias, resultadoE, { dispositivos: dispositivos.length, aceptados: e.aceptados, errores: [...e.errores], emergencia: true });
    if (resto.length === 0) {
      await bandeja.cerrarColaSiVacia(mundoId);
      return { resultado: resultadoE, items: emergencias.length };
    }
  }
  const normal = await despacharConReglas(deps, mundoId, uid, ahoraMs, dispositivos, resto, frenadas > 0 ? { emergenciasFrenadas: frenadas } : undefined);
  // Si la emergencia salió, eso es lo que pasó en esta vuelta, aunque lo demás siga esperando el silencio.
  return emergencias.length > 0 && normal.resultado !== 'enviado' ? { resultado: resultadoE, items: emergencias.length + normal.items } : normal;
}

/** El camino normal de la cola: respeta el silencio, el tope del día y el intervalo, y manda todo junto en una notificación. */
async function despacharConReglas(
  deps: DependenciasDeAvisos,
  mundoId: string,
  uid: string,
  ahoraMs: number,
  dispositivos: readonly Dispositivo[],
  pendientes: readonly ItemDeSalida[],
  extra?: Record<string, unknown>,
): Promise<{ readonly resultado: ResultadoDeCola; readonly items: number }> {
  const { bandeja, registro, notificador } = deps;
  const ids = (xs: readonly ItemDeSalida[]) => xs.map((x) => x.id);
  const terminar = async (xs: readonly ItemDeSalida[], resultado: ResultadoDeCola, detalle?: Record<string, unknown>) => {
    if (xs.length) await bandeja.cerrar(mundoId, ids(xs), resultado, detalle);
  };
  const zona = zonaValida(await registro.zonaHoraria(uid));
  const { hora, dia } = partesLocales(ahoraMs, zona);
  if (enSilencio(hora)) {
    await bandeja.liberar(mundoId, ids(pendientes));
    return { resultado: 'silencio', items: pendientes.length };
  }
  const reserva = await registro.reservar(uid, dia, ahoraMs, TOPE_DE_AVISOS_POR_DIA, INTERVALO_ENTRE_AVISOS_MS);
  if (reserva !== 'reservado') {
    await bandeja.liberar(mundoId, ids(pendientes));
    return { resultado: reserva, items: pendientes.length };
  }

  const r = await notificador.enviar(
    dispositivos.map((x) => x.token),
    avisoDeLote(pendientes, ahoraMs),
  );
  const malos = new Set(r.invalidos);
  for (const x of dispositivos) if (malos.has(x.token)) await registro.quitar(uid, x.id);
  const detalle = { dispositivos: dispositivos.length, aceptados: r.aceptados, errores: [...r.errores], ...(extra ?? {}) };
  const resultado: ResultadoDeCola = r.aceptados > 0 ? 'enviado' : 'fallo-fcm';
  await terminar(pendientes, resultado, detalle);
  await bandeja.cerrarColaSiVacia(mundoId);
  return { resultado, items: pendientes.length };
}

/** Barrido periódico: mira los mundos con avisos en cola (silencio que terminó, nuevo día, intervalo cumplido, mensajes que recién llegan). */
export async function barridoDeAvisos(deps: DependenciasDeAvisos, ahoraMs: number, tope = 50): Promise<{ readonly mundos: number; readonly enviados: number; readonly fallidos: readonly string[] }> {
  const mundos = await deps.bandeja.mundosConAvisosEnCola();
  let enviados = 0;
  const fallidos: string[] = [];
  for (const m of mundos.slice(0, tope)) {
    try {
      if ((await despacharCola(deps, m, ahoraMs)).resultado === 'enviado') enviados++;
    } catch {
      fallidos.push(m);
    }
  }
  return { mundos: mundos.length, enviados, fallidos };
}
