/** Parámetros que se ajustan sin tocar las reglas (docs/arquitectura-backend.md, sección 7). */
export interface ConfiguracionDelMotor {
  /** Días sin abrir la sesión a partir de los cuales el mundo deja de avanzar en segundo plano. */
  readonly diasHibernacion: number;
  /** Llamadas a la IA por jugador y por día; pasado el límite, contestan las plantillas. */
  readonly cuotaDiariaIA: number;
  /** Llamadas a la IA por miembro del equipo y por día (propuesta): pasado el tope, ese miembro contesta con plantilla y los demás siguen igual. */
  readonly cuotaDiariaIAPorMiembro: number;
}

/** Isidoro, 28/12/2026: se quita la hibernación por ahora (un jugador que vuelve a los 3 o 7 días no debe encontrar al equipo sin haber hecho nada). Se deja la perilla muy alta, no se borra: 10 años equivalen a nunca. Lo que acota el gasto de IA son las cuotas diarias. */
export const CONFIGURACION_POR_DEFECTO: ConfiguracionDelMotor = { diasHibernacion: 3650, cuotaDiariaIA: 100, cuotaDiariaIAPorMiembro: 20 }; // cuotas: (propuesta)

export const MS_POR_DIA = 24 * 3600 * 1000;
