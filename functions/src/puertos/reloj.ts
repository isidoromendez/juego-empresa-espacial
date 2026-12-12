/** El reloj entra por parámetro: el código de aplicación nunca llama a `new Date()` directamente. */
export interface Reloj {
  ahora(): Date;
}
