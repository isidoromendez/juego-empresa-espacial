/** El ingreso con correo y contraseña es para cuentas de administración creadas a mano (no hay alta desde la app): aparece únicamente con #ingreso en la dirección. Los jugadores no lo ven. */
export const ingresoConCorreoActivo = (hash: string): boolean => hash === '#ingreso';
