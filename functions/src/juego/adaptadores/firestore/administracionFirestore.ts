import type { Firestore } from 'firebase-admin/firestore';
import type { PuertoDeAdministracion, RegistroDeConsultaAdmin, ResumenDeMundo } from '../../puertos/administracion.js';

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
}
