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

/** Manda un aviso a los dispositivos de una persona; devuelve los tokens que FCM dio por inválidos. */
export interface Notificador {
  enviar(tokens: readonly string[], aviso: AvisoPush): Promise<{ readonly invalidos: readonly string[] }>;
}

/** Dispositivos registrados y contador diario de avisos de cada persona. */
export interface RegistroDeAvisos {
  dispositivos(uid: string): Promise<readonly Dispositivo[]>;
  quitar(uid: string, dispositivoId: string): Promise<void>;
  /** Zona horaria de la persona (la del perfil). */
  zonaHoraria(uid: string): Promise<string | null>;
  /** Reserva un aviso del día si queda cupo. */
  reservarDelDia(uid: string, dia: string, limite: number): Promise<boolean>;
}
