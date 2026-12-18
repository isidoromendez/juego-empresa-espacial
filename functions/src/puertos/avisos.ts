/** Un aviso push listo para mandar. `etiqueta` agrupa: un aviso nuevo reemplaza al anterior en el celular. */
export interface AvisoPush {
  readonly titulo: string;
  readonly texto: string;
  readonly etiqueta: string;
  /** Dirección dentro de la app a la que lleva el toque. */
  readonly enlace: string;
  /** Dirección completa (https) de una imagen que se muestra en el aviso; opcional. */
  readonly imagen?: string;
}

export interface Dispositivo {
  readonly id: string;
  readonly token: string;
}

/** Qué pasó al mandar un aviso: tokens que FCM dio por inválidos, cuántos se aceptaron y los códigos de error del resto. */
export interface ResultadoDeEnvio {
  readonly invalidos: readonly string[];
  readonly aceptados: number;
  readonly errores: readonly string[];
}

/** Manda un aviso a los dispositivos de una persona. */
export interface Notificador {
  enviar(tokens: readonly string[], aviso: AvisoPush): Promise<ResultadoDeEnvio>;
}

/** Dispositivos registrados y contador diario de avisos de cada persona. */
export interface RegistroDeAvisos {
  dispositivos(uid: string): Promise<readonly Dispositivo[]>;
  quitar(uid: string, dispositivoId: string): Promise<void>;
  /** Zona horaria de la persona (la del perfil). */
  zonaHoraria(uid: string): Promise<string | null>;
  /**
   * Reserva el aviso que se va a mandar ahora: `tope` si ya se mandaron `limite` en el día, `espera` si el último
   * salió hace menos de `intervaloMs`; si no, lo cuenta y devuelve `reservado`.
   */
  reservar(uid: string, dia: string, ahoraMs: number, limite: number, intervaloMs: number): Promise<'reservado' | 'tope' | 'espera'>;
  /** Lo mismo pero para emergencias: tienen su propio contador del día y su propio intervalo, aparte de los avisos comunes. */
  reservarEmergencia(uid: string, dia: string, ahoraMs: number, limite: number, intervaloMs: number): Promise<'reservado' | 'tope' | 'espera'>;
}

/** Un ítem de la bandeja de salida que puede terminar en un aviso. */
export interface ItemDeSalida {
  readonly id: string;
  readonly tipo: string;
  readonly datos: Record<string, unknown> | null;
  /** Desde cuándo vale avisarlo (un mensaje con demora de señal recién llega a esa hora). */
  readonly avisarDesdeMs: number;
}

/**
 * La cola de avisos de un mundo. Los ítems esperan acá hasta que se pueden mandar (fuera del silencio, con cupo
 * del día y separados de la notificación anterior) y salen juntos, en una sola notificación.
 */
export interface BandejaDeSalida {
  /** Toma, de una vez y sin que otro proceso los tome, los ítems sin despachar que ya valen (los tomados hace mucho se reintentan). */
  reclamar(mundoId: string, ahoraMs: number): Promise<readonly ItemDeSalida[]>;
  /** Da por terminados estos ítems, con lo que pasó. */
  cerrar(mundoId: string, ids: readonly string[], resultado: string, detalle?: Record<string, unknown>): Promise<void>;
  /** Devuelve a la cola ítems tomados que todavía no se pudieron mandar. */
  liberar(mundoId: string, ids: readonly string[]): Promise<void>;
  /** Última vez que la persona abrió la app: lo anterior a eso ya lo vio. */
  ultimaAperturaMs(mundoId: string): Promise<number>;
  /** Si el mundo ya no tiene nada en cola, lo marca para que el barrido no lo vuelva a mirar. */
  cerrarColaSiVacia(mundoId: string): Promise<void>;
  /** Mundos con avisos en cola (los mira el barrido periódico). */
  mundosConAvisosEnCola(): Promise<readonly string[]>;
}
