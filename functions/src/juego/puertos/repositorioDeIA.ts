import type { ConfigDeIALeida, EstadoDeIA, ProveedorIA } from '@light-delay/modelo';

export interface IADelJugador {
  readonly config: ConfigDeIALeida;
  /** `null` si la key guardada ya no se puede abrir (se perdió el secreto o el dato está dañado): hay que cargarla de nuevo. */
  readonly clave: string | null;
}

/** La IA que cada jugador eligió: proveedor, modelo y su API key (cifrada en el almacenamiento, que solo el servidor toca). */
export interface RepositorioDeIA {
  leer(uid: string): Promise<IADelJugador | null>;
  guardar(uid: string, datos: { readonly proveedor: ProveedorIA; readonly modelo: string; readonly baseUrl?: string; readonly clave: string }, ahoraMs: number): Promise<void>;
  borrar(uid: string): Promise<void>;
  marcarEstado(uid: string, estado: EstadoDeIA, mensaje: string | undefined, ahoraMs: number): Promise<void>;
}
