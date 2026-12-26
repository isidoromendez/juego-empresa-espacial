import type { SeccionAdmin } from '@light-delay/modelo';

/** Lo que la consulta de administración necesita de afuera: quién es administrador, el registro de lo que se consultó, los mundos y su charla. */
export interface ResumenDeMundo {
  readonly mundoId: string;
  readonly proximoEventoMs?: number;
  readonly ultimaAperturaMs?: number;
}

export interface RegistroDeConsultaAdmin {
  readonly enMs: number;
  readonly email: string;
  readonly uid: string;
  readonly consulta: unknown;
  /** `false` si se la negó por no ser administrador (se registra igual: es lo que hay que poder mirar). */
  readonly permitida: boolean;
}

export interface MensajeDeCanalAdmin {
  readonly de: string;
  readonly texto: string;
  readonly txMs: number;
  readonly rxMs?: number;
}

export interface PuertoDeAdministracion {
  /** Si ese uid está en la lista de administradores (un documento por uid, que se carga a mano). Vale cualquier forma de ingreso: el uid no se falsifica. */
  esAdministrador(uid: string): Promise<boolean>;
  registrar(entrada: RegistroDeConsultaAdmin): Promise<void>;
  listarMundos(limite: number): Promise<readonly ResumenDeMundo[]>;
  /** Los últimos mensajes del canal de la empresa del jugador con ese miembro, del más nuevo al más viejo. */
  mensajesDelCanal(mundoId: string, canalId: string, limite: number): Promise<readonly MensajeDeCanalAdmin[]>;
  /** Borra el mundo y todo lo que cuelga de él. No toca `usuarios`. */
  eliminarMundo(mundoId: string): Promise<void>;
}

/** Lo que guarda el proveedor de personas de cada miembro (personalidad, relación, memoria, historial), ya armado en secciones legibles. Lo implementa `entrada`, que es quien conecta los dos módulos. */
export interface FichasParaAdministracion {
  secciones(mundoId: string, personaId: string, ahoraMs: number): Promise<readonly SeccionAdmin[] | undefined>;
  /** Borra del proveedor todo lo de ese mundo. */
  eliminarMundo(mundoId: string): Promise<void>;
}
