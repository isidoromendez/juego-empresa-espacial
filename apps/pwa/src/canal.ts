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
