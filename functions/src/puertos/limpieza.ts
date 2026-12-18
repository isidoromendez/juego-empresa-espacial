/** Resultado de una limpieza: cuántos documentos se borraron de cada colección. */
export interface ResumenDeLimpieza {
  readonly salida: number;
  readonly anexos: number;
}

/**
 * Borra lo viejo que solo sirve de historia: los ítems ya despachados de la bandeja de salida y los anexos
 * (movimientos, usos de la IA, novedades). Nadie los lee desde la app. No toca lo que sigue en cola ni los
 * anexos con ruta propia (mensajes de los canales).
 */
export interface Limpieza {
  limpiar(corteSalidaMs: number, corteAnexosMs: number): Promise<ResumenDeLimpieza>;
}
