import type { Firestore } from 'firebase-admin/firestore';
import { type EstadoDePlataforma, type PuertoDePlataforma, PLATAFORMA_ACTIVA } from '../../puertos/plataforma.js';

/** `plataforma/estado` lo lee cualquiera que haya ingresado (la PWA muestra el cartel y calcula la hora del mundo; las reglas también lo leen) y lo escribe solo el servidor. Los intentos fallidos están aparte, en `sistema/plataformaIntentos` (cerrado). */
const RUTA = 'plataforma/estado';
const RUTA_INTENTOS = 'sistema/plataformaIntentos';

function leerDoc(d: FirebaseFirestore.DocumentSnapshot): EstadoDePlataforma {
  if (!d.exists) return PLATAFORMA_ACTIVA;
  const pausa = d.get('pausaAcumuladaMs');
  const detenidaEnMs = d.get('detenidaEnMs');
  return {
    // Ante cualquier valor raro el estado es "detenida": ante la duda, apagado.
    estado: d.get('estado') === 'activa' ? 'activa' : 'detenida',
    pausaAcumuladaMs: typeof pausa === 'number' && Number.isFinite(pausa) && pausa > 0 ? Math.trunc(pausa) : 0,
    ...(typeof detenidaEnMs === 'number' ? { detenidaEnMs } : {}),
    ...(typeof d.get('detenidaPor') === 'string' ? { detenidaPor: d.get('detenidaPor') as string } : {}),
  };
}

export class PlataformaFirestore implements PuertoDePlataforma {
  constructor(private readonly db: Firestore) {}

  async leer(): Promise<EstadoDePlataforma> {
    return leerDoc(await this.db.doc(RUTA).get());
  }

  detener(enMs: number, uid: string): Promise<EstadoDePlataforma> {
    return this.db.runTransaction(async (tx) => {
      const ref = this.db.doc(RUTA);
      const actual = leerDoc(await tx.get(ref));
      if (actual.estado === 'detenida') return actual;
      const nuevo: EstadoDePlataforma = { estado: 'detenida', pausaAcumuladaMs: actual.pausaAcumuladaMs, detenidaEnMs: enMs, detenidaPor: uid };
      tx.set(ref, { ...nuevo, actualizadoEnMs: enMs });
      return nuevo;
    });
  }

  reanudar(enMs: number, uid: string): Promise<EstadoDePlataforma> {
    return this.db.runTransaction(async (tx) => {
      const ref = this.db.doc(RUTA);
      const doc = await tx.get(ref);
      const actual = leerDoc(doc);
      if (actual.estado === 'activa' && doc.exists) return actual;
      const pausa = Math.max(0, enMs - (actual.detenidaEnMs ?? enMs));
      const nuevo: EstadoDePlataforma = { estado: 'activa', pausaAcumuladaMs: actual.pausaAcumuladaMs + pausa };
      tx.set(ref, { ...nuevo, reanudadaPor: uid, actualizadoEnMs: enMs });
      return nuevo;
    });
  }

  async fallidosDesde(desdeMs: number): Promise<number> {
    const v = (await this.db.doc(RUTA_INTENTOS).get()).get('fallidosMs') as unknown;
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && x >= desdeMs).length : 0;
  }

  async anotarFallido(enMs: number): Promise<void> {
    await this.db.runTransaction(async (tx) => {
      const ref = this.db.doc(RUTA_INTENTOS);
      const v = (await tx.get(ref)).get('fallidosMs') as unknown;
      const previos = Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
      tx.set(ref, { fallidosMs: [...previos, enMs].slice(-20) });
    });
  }
}
