import type { EntradaDeReflexionDebida, EntradaDeReflexionar, SalidaDeReflexionar } from '@light-delay/contrato';

/**
 * Puerto hacia el proveedor de personas para la reflexión periódica: lo único que el juego sabe es el contrato.
 * (La pieza que lo conecta con el proveedor real está en `entrada`.)
 */
export interface Reflexionador {
  /** Barato: ¿le toca reflexionar a esta persona? No llama al modelo. */
  reflexionDebida(entrada: EntradaDeReflexionDebida): Promise<boolean>;
  reflexionar(entrada: EntradaDeReflexionar): Promise<SalidaDeReflexionar>;
}
