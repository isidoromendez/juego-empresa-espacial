import type { Firestore } from 'firebase-admin/firestore';
import type { Limpieza, ResumenDeLimpieza } from '../../puertos/limpieza.js';

const PAGINA = 400;
const RONDAS_MAXIMAS = 25;

/**
 * Borra lo viejo de `mundos/{m}/salida` (solo lo ya despachado, por `creadoEn`) de `mundos/{m}/anexos` (por `enMs`) de `mundos/{m}/comandos` (por `procesadoEn`) y de la bandeja de eventos (`eventos`, `decisionesDeBandeja` y las entradas de cada miembro, por `enMs`).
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

  async limpiar(cortes: { readonly salidaMs: number; readonly anexosMs: number; readonly comandosMs: number; readonly eventosMs: number; readonly actividadMs: number }): Promise<ResumenDeLimpieza> {
    let salida = 0;
    let anexos = 0;
    let comandos = 0;
    let eventos = 0;
    let actividad = 0;
    for (const m of await this.db.collection('mundos').listDocuments()) {
      salida += await this.borrarViejos(`mundos/${m.id}/salida`, 'creadoEn', cortes.salidaMs, (d) => d.get('despachado') === true);
      anexos += await this.borrarViejos(`mundos/${m.id}/anexos`, 'enMs', cortes.anexosMs);
      comandos += await this.borrarViejos(`mundos/${m.id}/comandos`, 'procesadoEn', cortes.comandosMs);
      actividad += await this.borrarViejos(`mundos/${m.id}/empresas/e-jugador/actividad`, 'enMs', cortes.actividadMs);
      eventos += await this.borrarViejos(`mundos/${m.id}/eventos`, 'enMs', cortes.eventosMs);
      eventos += await this.borrarViejos(`mundos/${m.id}/decisionesDeBandeja`, 'enMs', cortes.eventosMs);
      for (const b of await this.db.collection(`mundos/${m.id}/bandejas`).listDocuments()) eventos += await this.borrarViejos(`mundos/${m.id}/bandejas/${b.id}/entradas`, 'enMs', cortes.eventosMs);
    }
    return { salida, anexos, comandos, eventos, actividad };
  }
}
