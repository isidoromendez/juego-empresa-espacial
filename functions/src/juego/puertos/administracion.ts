/** Lo que la consulta de administración necesita de afuera: quién es administrador, el registro de lo que se consultó y la lista de mundos. */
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

export interface PuertoDeAdministracion {
  /** Si el mail está en la lista de administradores (un documento por mail, en minúsculas, que se carga a mano). */
  esAdministrador(email: string): Promise<boolean>;
  registrar(entrada: RegistroDeConsultaAdmin): Promise<void>;
  listarMundos(limite: number): Promise<readonly ResumenDeMundo[]>;
}
