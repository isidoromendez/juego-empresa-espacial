import type { Firestore } from 'firebase-admin/firestore';
import type { Limpieza, ResumenDeLimpieza } from '../../puertos/limpieza.js';

const PAGINA = 400;
const RONDAS_MAXIMAS = 25;

/**
 * Borra lo viejo de `mundos/{m}/salida` (solo lo ya despachado, por `creadoEn`) y de `mundos/{m}/anexos` (por `enMs`).
 * Consulta por un solo campo para no necesitar índices compuestos; el filtro de `despachado` se hace acá.
 */
export class LimpiezaFirestore implements Limpieza {
  constructor(private readonly db: Firestore) {}

  private async borrarViejos(coleccion: string, campo: string, corteMs: number, soloSi?: (d: FirebaseFirestore.QueryDocumentSnapshot) => boolean): Promise<number> {
    let borrados = 0;
    for (let ronda = 0; ronda < RONDAS_MAXIMAS; ronda++) {
      const q = await this.db.collection(coleccion).where(campo, '<', corteMs).limit(PAGINA).get();
      const porBorrar = q.docs.filter((d) => (soloSi ? soloSi(d) : true));
      if (porBorrar.length === 0) break;
      const lote = this.db.batch();
      for (const d of porBorrar) lote.delete(d.ref);
      await lote.commit();
      borrados += porBorrar.length;
      if (q.size < PAGINA) break;
    }
    return borrados;
  }

  async limpiar(corteSalidaMs: number, corteAnexosMs: number): Promise<ResumenDeLimpieza> {
    let salida = 0;
    let anexos = 0;
    for (const m of await this.db.collection('mundos').listDocuments()) {
      salida += await this.borrarViejos(`mundos/${m.id}/salida`, 'creadoEn', corteSalidaMs, (d) => d.get('despachado') === true);
      anexos += await this.borrarViejos(`mundos/${m.id}/anexos`, 'enMs', corteAnexosMs);
    }
    return { salida, anexos };
  }
}
