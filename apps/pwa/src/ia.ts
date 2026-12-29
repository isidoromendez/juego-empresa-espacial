import type { ConfigDeIALeida } from '@light-delay/modelo';

/** Lo que la PWA le dice al jugador sobre su IA, a partir de lo que hay guardado. Funciones puras. */
export type SituacionDeIA =
  | { readonly tipo: 'cargando' }
  /** Sin IA propia y sin permiso de la casa: el mundo no puede pensar. */
  | { readonly tipo: 'falta' }
  | { readonly tipo: 'casa' }
  | { readonly tipo: 'rechazada'; readonly mensaje: string }
  | { readonly tipo: 'aviso'; readonly mensaje: string }
  | { readonly tipo: 'ok' };

export function situacionDeIA(config: ConfigDeIALeida | null | undefined, esAdministrador: boolean | undefined): SituacionDeIA {
  if (config === undefined) return { tipo: 'cargando' };
  if (config === null) {
    if (esAdministrador === undefined) return { tipo: 'cargando' };
    return esAdministrador ? { tipo: 'casa' } : { tipo: 'falta' };
  }
  if (config.estado === 'invalida') return { tipo: 'rechazada', mensaje: config.mensaje ?? 'El proveedor rechazó tu API key.' };
  if (config.estado === 'sin-credito') return { tipo: 'aviso', mensaje: 'Tu proveedor dice que no tenés crédito o llegaste al límite. Si sigue así, tu equipo no va a poder contestar.' };
  if (config.estado === 'otro') return { tipo: 'aviso', mensaje: 'El último pedido a tu proveedor falló. Si se repite, revisá el modelo o la key.' };
  return { tipo: 'ok' };
}

/** Se puede crear la empresa solo si el mundo va a poder pensar. */
export const puedeCrearEmpresa = (s: SituacionDeIA): boolean => s.tipo === 'ok' || s.tipo === 'casa' || s.tipo === 'aviso';
