/** Resultado de una limpieza: cuántos documentos se borraron de cada colección. */
export interface ResumenDeLimpieza {
  readonly salida: number;
  readonly anexos: number;
  readonly comandos: number;
  readonly eventos: number;
  readonly actividad: number;
}

/**
 * Borra lo viejo que solo sirve de historia: los ítems ya despachados de la bandeja de salida y los anexos
 * (movimientos, usos de la IA, novedades) y el registro de eventos de la bandeja (7 días). Los registros de comandos (la clave de idempotencia y la respuesta guardada) solo importan para reintentos, que ocurren en segundos o minutos. Nadie los lee desde la app. No toca lo que sigue en cola ni los
 * anexos con ruta propia (mensajes de los canales).
 */
export interface Limpieza {
  limpiar(cortes: { readonly salidaMs: number; readonly anexosMs: number; readonly comandosMs: number; readonly eventosMs: number; readonly actividadMs: number }): Promise<ResumenDeLimpieza>;
}
