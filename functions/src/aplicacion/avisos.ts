/**
 * Política de avisos push: pocos y que valgan la pena. Solo avisan lo urgente (una decisión nueva,
 * la caja en riesgo); hay un tope por día y un horario de silencio. Todos los números son propuestas.
 */
import { mundoDe } from '@light-delay/modelo';
import type { AvisoPush, Notificador, RegistroDeAvisos } from '../puertos/avisos.js';

export const TOPE_DE_AVISOS_POR_DIA = 5;
/** Silencio de 23:00 a 08:00 en la hora de la persona. */
export const SILENCIO_DESDE_HORA = 23;
export const SILENCIO_HASTA_HORA = 8;
export const ZONA_POR_DEFECTO = 'America/Argentina/Buenos_Aires';

export type ResultadoDeAviso = 'enviado' | 'silencio' | 'tope' | 'sin-dispositivos' | 'no-avisa';

export interface PartidaDeSalida {
  readonly tipo?: string;
  readonly datos?: Record<string, unknown> | null;
}

/** Texto de plantilla (sin IA) de lo que se avisa; `null` si ese tipo no genera push. */
export function avisoDeSalida(item: PartidaDeSalida): AvisoPush | null {
  const d = item.datos ?? {};
  if (item.tipo === 'decision-nueva') {
    return { titulo: 'Decisión pendiente', texto: `${String(d['titulo'] ?? 'Hay algo para resolver')}. Tenés unas horas para responder.`, etiqueta: 'decision', enlace: '/?pestana=hoy' };
  }
  if (item.tipo === 'caja-baja') {
    return { titulo: 'Caja baja', texto: 'La caja de tu empresa está por debajo de lo que necesitás para el mes.', etiqueta: 'caja', enlace: '/?pestana=operaciones' };
  }
  return null;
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

/** Decide y manda el aviso de un ítem de la bandeja de salida. */
export async function despacharAviso(
  deps: { registro: RegistroDeAvisos; notificador: Notificador },
  mundoId: string,
  item: PartidaDeSalida,
  ahoraMs: number,
): Promise<ResultadoDeAviso> {
  const aviso = avisoDeSalida(item);
  if (!aviso) return 'no-avisa';
  const uid = mundoId.startsWith('m-') ? mundoId.slice(2) : null;
  if (!uid || mundoDe(uid) !== mundoId) return 'no-avisa';
  const dispositivos = await deps.registro.dispositivos(uid);
  if (dispositivos.length === 0) return 'sin-dispositivos';
  const zona = zonaValida(await deps.registro.zonaHoraria(uid));
  const { hora, dia } = partesLocales(ahoraMs, zona);
  if (enSilencio(hora)) return 'silencio';
  if (!(await deps.registro.reservarDelDia(uid, dia, TOPE_DE_AVISOS_POR_DIA))) return 'tope';
  const r = await deps.notificador.enviar(
    dispositivos.map((x) => x.token),
    aviso,
  );
  const malos = new Set(r.invalidos);
  for (const x of dispositivos) if (malos.has(x.token)) await deps.registro.quitar(uid, x.id);
  return 'enviado';
}
