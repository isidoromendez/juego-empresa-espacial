import type { EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';

/**
 * Puerto hacia el proveedor de personas: lo único que el juego sabe de él es el contrato.
 * (La pieza que lo conecta con el proveedor real está en `entrada`.)
 */
export interface Despertador {
  despertar(entrada: EntradaDeDespertar): Promise<SalidaDeDespertar>;
}
