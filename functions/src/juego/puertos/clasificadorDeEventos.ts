import type { EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';

/**
 * Puerto hacia el clasificador de eventos (docs/arquitectura-miembros-y-modelos.md, sección 23): dado un evento y los
 * intereses vigentes, dice cuánto le importa a cada uno. No decide a quién se le avisa (lo decide el router con un umbral)
 * y no sabe qué modelo hay atrás (Gemini Decision 2, Gemini común, uno falso en los tests).
 */
export interface ClasificadorDeEventos {
  clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar>;
}
