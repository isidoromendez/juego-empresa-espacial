/** Navegación de Ajustes (docs/ui.md): un índice con dos secciones, "de Light Delay" y "de la empresa".
 *  `null` es la consola con sus pestañas. Diagnóstico cuelga de los ajustes de Light Delay. */
export type PantallaDeAjustes = 'indice' | 'juego' | 'empresa' | 'diagnostico';

/** A dónde lleva "Volver" desde cada pantalla (`null`: de vuelta a las pestañas). */
export function volverDe(pantalla: PantallaDeAjustes): PantallaDeAjustes | null {
  switch (pantalla) {
    case 'diagnostico':
      return 'juego';
    case 'juego':
    case 'empresa':
      return 'indice';
    case 'indice':
      return null;
  }
}

/** La pantalla con la que abre la app: `#diagnostico` en la dirección abre el diagnóstico. */
export function pantallaDeLaDireccion(hash: string): PantallaDeAjustes | null {
  return hash === '#diagnostico' ? 'diagnostico' : null;
}

/** El título de cada pantalla; `nombreDeEmpresa` es el de la empresa del jugador, si ya la tiene. */
export function tituloDeAjustes(pantalla: PantallaDeAjustes, nombreDeEmpresa: string | null): string {
  switch (pantalla) {
    case 'indice':
      return 'Ajustes';
    case 'juego':
      return 'Ajustes de Light Delay';
    case 'empresa':
      return nombreDeEmpresa ? `Ajustes de ${nombreDeEmpresa}` : 'Ajustes de la empresa';
    case 'diagnostico':
      return 'Costo de IA y diagnóstico';
  }
}
