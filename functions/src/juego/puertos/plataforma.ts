/**
 * El interruptor de la plataforma. Mientras está detenida no corre nada del juego (ni el segundo plano, ni los comandos, ni la IA)
 * y el tiempo de todos los mundos queda congelado: al reanudar siguen donde estaban, sin ponerse al día de golpe.
 */
export interface EstadoDePlataforma {
  readonly estado: 'activa' | 'detenida';
  /** Suma de todas las pausas ya terminadas. La hora del mundo es la hora real menos esto (y menos la pausa en curso, si la hay). */
  readonly pausaAcumuladaMs: number;
  readonly detenidaEnMs?: number;
  readonly detenidaPor?: string;
}

export const PLATAFORMA_ACTIVA: EstadoDePlataforma = { estado: 'activa', pausaAcumuladaMs: 0 };

export interface PuertoDePlataforma {
  leer(): Promise<EstadoDePlataforma>;
  /** Idempotente: si ya estaba detenida no cambia nada (no pisa el momento en que se detuvo). */
  detener(enMs: number, uid: string): Promise<EstadoDePlataforma>;
  /** Suma la pausa que terminó y la pone en marcha. Idempotente. */
  reanudar(enMs: number, uid: string): Promise<EstadoDePlataforma>;
  /** Intentos fallidos de reanudar desde `desdeMs` (para frenar a quien prueba claves). */
  fallidosDesde(desdeMs: number): Promise<number>;
  anotarFallido(enMs: number): Promise<void>;
}
