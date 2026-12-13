/** Parámetros que se ajustan sin tocar las reglas (docs/arquitectura-backend.md, sección 7). */
export interface ConfiguracionDelMotor {
  /** Días sin abrir la sesión a partir de los cuales el mundo deja de avanzar en segundo plano. */
  readonly diasHibernacion: number;
}

/** Decidido por Isidoro el 04/12/2026: 3 días; se sube cuando haya más jugadores. */
export const CONFIGURACION_POR_DEFECTO: ConfiguracionDelMotor = { diasHibernacion: 3 };

export const MS_POR_DIA = 24 * 3600 * 1000;
