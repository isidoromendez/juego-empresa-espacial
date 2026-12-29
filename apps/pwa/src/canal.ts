/** Lógica de la vista de canales: estados de los mensajes y tiempos. Funciones puras (docs/ui.md). */
export interface MensajeVista {
  id: string;
  de: 'jugador' | 'persona';
  /** En el canal de la empresa: quién lo escribió. */
  nombre?: string;
  texto: string;
  txMs: number;
  rxMs: number;
  ackMs: number;
  demoraMs: number;
  visibleDesdeMs: number;
}

export type EstadoDeMensaje = 'TX' | 'ACK' | 'RX';

/** Los tuyos pasan de TX a ACK cuando vuelve la confirmación; los que te llegan están en RX. */
export function estadoDeMensaje(m: MensajeVista, ahoraMs: number): EstadoDeMensaje {
  if (m.de === 'persona') return 'RX';
  return ahoraMs >= m.ackMs ? 'ACK' : 'TX';
}

/** Segundos que faltan para saber que llegó el mensaje (0 si ya se sabe). */
export function segundosParaAck(m: MensajeVista, ahoraMs: number): number {
  return Math.max(0, Math.ceil((m.ackMs - ahoraMs) / 1000));
}

/** Hay respuesta en camino: tu último mensaje visible no tiene contestación todavía. */
export function esperandoRespuesta(mensajes: readonly MensajeVista[]): boolean {
  const ult = [...mensajes].sort((a, b) => a.visibleDesdeMs - b.visibleDesdeMs).at(-1);
  return ult?.de === 'jugador';
}

/** "RESP. MÍN.": lo mínimo que puede tardar una respuesta, ida y vuelta de la luz. */
export function respuestaMinimaMs(mensajes: readonly MensajeVista[]): number | null {
  const ult = [...mensajes].sort((a, b) => a.visibleDesdeMs - b.visibleDesdeMs).at(-1);
  return ult ? 2 * ult.demoraMs : null;
}

export function textoDuracion(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} s`;
  const min = Math.floor(s / 60);
  return `${min} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;
}

/** Mezcla mensajes nuevos con los que ya había (sin repetir) y los deja por orden de llegada. */
export function unirMensajes(actuales: readonly MensajeVista[], nuevos: readonly MensajeVista[]): MensajeVista[] {
  const porId = new Map(actuales.map((m) => [m.id, m]));
  for (const m of nuevos) porId.set(m.id, m);
  return [...porId.values()].sort((a, b) => a.visibleDesdeMs - b.visibleDesdeMs || a.id.localeCompare(b.id));
}

/** Cuántos mensajes se piden por vez, y cuántos se dejan en pantalla como máximo cuando se está al final de la charla. */
export const TAMANO_DE_PAGINA = 30;
export const MAXIMO_EN_VENTANA = 120;

/**
 * Deja a lo sumo `maximo` mensajes, descartando los más viejos (los de arriba): en una charla larga solo pesa lo último y lo anterior se vuelve a pedir
 * si se sube a leerlo. Devuelve `descartoAlgo` para saber que hay más arriba. Los mensajes ya vienen por orden de llegada.
 */
export function recortarVentana(mensajes: readonly MensajeVista[], maximo: number): { readonly mensajes: readonly MensajeVista[]; readonly descartoAlgo: boolean } {
  if (mensajes.length <= maximo) return { mensajes, descartoAlgo: false };
  return { mensajes: mensajes.slice(mensajes.length - maximo), descartoAlgo: true };
}

/** El último mensaje de un canal, para la lista. */
export interface UltimoMensaje {
  readonly de: 'jugador' | 'persona';
  readonly nombre?: string;
  readonly texto: string;
  readonly visibleDesdeMs: number;
}

/** Hay algo sin leer si lo último lo escribió otro y llegó después de la última vez que abriste el canal. */
export const haySinLeer = (ultimo: UltimoMensaje | null, leidoMs: number): boolean => ultimo !== null && ultimo.de === 'persona' && ultimo.visibleDesdeMs > leidoMs;

/** Primero lo que tiene algo sin leer; después lo más reciente; los canales sin mensajes al final, por nombre. */
export function ordenarFilas<T extends { readonly titulo: string; readonly ultimo: UltimoMensaje | null; readonly sinLeer: boolean }>(filas: readonly T[]): T[] {
  return [...filas].sort(
    (a, b) =>
      Number(b.sinLeer) - Number(a.sinLeer) ||
      (b.ultimo?.visibleDesdeMs ?? -Infinity) - (a.ultimo?.visibleDesdeMs ?? -Infinity) ||
      a.titulo.localeCompare(b.titulo, 'es'),
  );
}

/** La vista previa de una fila: "Vos: …" o el nombre de quien escribió, en una línea. */
export function vistaPrevia(u: UltimoMensaje | null, largo = 70): string {
  if (!u) return 'Sin mensajes todavía';
  const quien = u.de === 'jugador' ? 'Vos: ' : u.nombre ? `${u.nombre}: ` : '';
  const t = `${quien}${u.texto.replace(/\s+/g, ' ').trim()}`;
  return t.length > largo ? `${t.slice(0, largo - 1)}…` : t;
}

const DIA = 86_400_000;
/** La hora de la fila: la hora si fue hoy, "ayer", o el día y el mes. */
export function horaDeLista(ms: number, ahoraMs: number): string {
  const d = new Date(ms);
  const inicioDeHoy = new Date(ahoraMs).setHours(0, 0, 0, 0);
  if (ms >= inicioDeHoy) return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (ms >= inicioDeHoy - DIA) return 'ayer';
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
}

/** Las iniciales para el círculo de la fila (hasta dos letras). */
export function iniciales(titulo: string): string {
  const palabras = titulo.split(/[\s↔·]+/).filter((p) => /^\p{L}/u.test(p));
  return palabras.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

export interface Integrante {
  readonly nombre: string;
  readonly puesto: string;
}

/** Quiénes están en el canal, en una línea. Si vos participás, vas primero. */
export function textoDeIntegrantes(integrantes: readonly Integrante[], participas: boolean): string {
  const otros = integrantes.map((i) => (i.puesto ? `${i.nombre} (${i.puesto})` : i.nombre));
  return (participas ? ['Vos', ...otros] : otros).join(', ');
}
