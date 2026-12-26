import type { MensajeDeCanalAdmin, PuertoDeAdministracion, RegistroDeConsultaAdmin, ResumenDeMundo } from '../../puertos/administracion.js';

/** La administración en memoria, para pruebas de los casos de uso (sin Firebase). */
export class AdministracionEnMemoria implements PuertoDeAdministracion {
  readonly registro: RegistroDeConsultaAdmin[] = [];
  readonly eliminados: string[] = [];
  readonly mensajes: Record<string, readonly MensajeDeCanalAdmin[]> = {};
  constructor(
    private readonly administradores: readonly string[] = [],
    private readonly mundos: readonly ResumenDeMundo[] = [],
  ) {}
  async esAdministrador(email: string): Promise<boolean> {
    return this.administradores.includes(email);
  }
  async registrar(entrada: RegistroDeConsultaAdmin): Promise<void> {
    this.registro.push(entrada);
  }
  async listarMundos(limite: number): Promise<readonly ResumenDeMundo[]> {
    return this.mundos.slice(0, limite);
  }
  async mensajesDelCanal(mundoId: string, canalId: string, limite: number): Promise<readonly MensajeDeCanalAdmin[]> {
    return (this.mensajes[`${mundoId}/${canalId}`] ?? []).slice(0, limite);
  }
  async eliminarMundo(mundoId: string): Promise<void> {
    this.eliminados.push(mundoId);
  }
}
