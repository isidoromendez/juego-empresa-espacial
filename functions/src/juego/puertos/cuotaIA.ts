import type { TipoTrabajoIA, UsoIA } from './modeloIA.js';

/** Cuota diaria de llamadas a la IA por jugador. Se reserva antes de llamar y se devuelve si la llamada falla. */
export interface CuotaIA {
  /** `true` si quedaba cupo y lo reservó; `false` si se superó el límite del día. */
  reservar(uid: string, dia: string, limite: number): Promise<boolean>;
  devolver(uid: string, dia: string): Promise<void>;
  /** Lo mismo, pero del cupo diario de un miembro del equipo (propuesta): ninguno se lleva toda la cuota del jugador. */
  reservarDeMiembro(uid: string, dia: string, personaId: string, limite: number): Promise<boolean>;
  devolverDeMiembro(uid: string, dia: string, personaId: string): Promise<void>;
  /** Los miembros de un mundo nuevo arrancan con el cupo del día en cero: los ids se repiten entre mundos (el asistente es siempre `p-1`) y no deben heredar lo que gastó el mundo anterior. El tope del jugador no se toca. */
  reiniciarMiembros(uid: string, dia: string): Promise<void>;
  /** Suma lo que gastó una llamada lograda (tokens y tiempo) al tablero de costo del día. */
  registrar(uid: string, dia: string, tarea: TipoTrabajoIA, uso: UsoIA): Promise<void>;
}
