import type { Firestore } from 'firebase-admin/firestore';
import type { MensajeDeCanalAdmin, PuertoDeAdministracion, RegistroDeConsultaAdmin, ResumenDeMundo } from '../../puertos/administracion.js';

/**
 * Administradores: `administradores/{mail en minúsculas}` (se carga a mano desde la consola; un documento cualquiera alcanza).
 * Registro: `auditoriaAdmin/{auto}`. Los dos los niegan las reglas: solo los toca el servidor.
 */
export class AdministracionFirestore implements PuertoDeAdministracion {
  constructor(private readonly db: Firestore) {}

  async esAdministrador(email: string): Promise<boolean> {
    if (!email || email.includes('/')) return false;
    return (await this.db.doc(`administradores/${email}`).get()).exists;
  }

  async registrar(entrada: RegistroDeConsultaAdmin): Promise<void> {
    await this.db.collection('auditoriaAdmin').add({ ...entrada, consulta: JSON.parse(JSON.stringify(entrada.consulta)) as unknown });
  }

  async listarMundos(limite: number): Promise<readonly ResumenDeMundo[]> {
    const q = await this.db.collection('mundos').limit(limite).get();
    return q.docs.map((d) => {
      const proximo = d.get('proximoEventoMs') as number | undefined;
      const apertura = d.get('ultimaAperturaMs') as number | undefined;
      return { mundoId: d.id, ...(typeof proximo === 'number' ? { proximoEventoMs: proximo } : {}), ...(typeof apertura === 'number' ? { ultimaAperturaMs: apertura } : {}) };
    });
  }

  async mensajesDelCanal(mundoId: string, canalId: string, limite: number): Promise<readonly MensajeDeCanalAdmin[]> {
    const q = await this.db.collection(`mundos/${mundoId}/empresas/e-jugador/canales/${canalId}/mensajes`).orderBy('txMs', 'desc').limit(limite).get();
    return q.docs.map((d) => ({
      de: String(d.get('de') ?? '?'),
      texto: String(d.get('texto') ?? ''),
      txMs: Number(d.get('txMs') ?? 0),
      ...(typeof d.get('rxMs') === 'number' ? { rxMs: d.get('rxMs') as number } : {}),
    }));
  }

  async eliminarMundo(mundoId: string): Promise<void> {
    if (!mundoId || mundoId.includes('/')) throw new Error('Id de mundo inválido.');
    await this.db.recursiveDelete(this.db.doc(`mundos/${mundoId}`));
  }
}
