/** Texto para el jugador a partir de un error de la función `comando` o de la red (PR 8.4). Función pura. */
export function textoDeError(e: unknown, enLinea: boolean, porDefecto: string): string {
  if (!enLinea) return 'Estás sin conexión. Probá de nuevo cuando vuelva.';
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  const codigo = typeof code === 'string' ? code.replace(/^functions\//, '') : '';
  switch (codigo) {
    case 'unavailable':
    case 'deadline-exceeded':
    case 'internal':
      return 'No pudimos comunicarnos con el servidor. Probá de nuevo en un momento.';
    case 'unauthenticated':
      return 'Tu sesión venció. Salí y volvé a entrar.';
    case 'resource-exhausted':
      return 'Hiciste muchos pedidos seguidos. Esperá un rato y probá otra vez.';
    case 'permission-denied':
    case 'failed-precondition':
    case 'invalid-argument':
    case 'not-found':
    case 'already-exists':
      // Estos los escribe el servidor para el jugador (por ejemplo "No alcanza la caja").
      return typeof message === 'string' && message.trim() !== '' ? message : porDefecto;
    default:
      return porDefecto;
  }
}
