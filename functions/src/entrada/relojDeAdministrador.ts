import type { Firestore } from 'firebase-admin/firestore';
import type { Reloj } from '../juego/puertos/reloj.js';

/**
 * El reloj adelantado es una herramienta de administrador (no hay "cuentas de prueba": un administrador es quien figura en `administradores/{uid}`).
 * El desfase vive en `usuarios/{uid}/admin/reloj` (lo escribe solo el servidor; la PWA y las reglas lo leen).
 */
export const rutaDelDesfase = (uid: string): string => `usuarios/${uid}/admin/reloj`;

/** Reloj del sistema más un desfase: el tiempo del mundo de un administrador. */
export class RelojConDesfase implements Reloj {
  /** `pausaMs`: el tiempo que la plataforma estuvo detenida; la hora del mundo no lo vivió. No forma parte del desfase del administrador (no se guarda con él). */
  constructor(private desfaseMs = 0, private readonly pausaMs = 0) {}
  ahora(): Date {
    return new Date(Date.now() + this.desfaseMs - this.pausaMs);
  }
  get desfase(): number {
    return this.desfaseMs;
  }
  sumar(ms: number): void {
    this.desfaseMs += ms;
  }
}

const esUid = (uid: string): boolean => uid !== '' && !uid.includes('/');

/** Si el uid figura entre los administradores. */
export async function esAdministradorPorUid(db: Firestore, uid: string): Promise<boolean> {
  if (!esUid(uid)) return false;
  return (await db.doc(`administradores/${uid}`).get()).exists;
}

/** Desfase de ese uid; 0 si nunca adelantó el reloj o si ya no es administrador. */
export async function leerDesfase(db: Firestore, uid: string): Promise<number> {
  if (!esUid(uid)) return 0;
  const v = (await db.doc(rutaDelDesfase(uid)).get()).get('desfaseMs');
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) return 0;
  return (await esAdministradorPorUid(db, uid)) ? v : 0;
}

export async function guardarDesfase(db: Firestore, uid: string, desfaseMs: number): Promise<void> {
  await db.doc(rutaDelDesfase(uid)).set({ desfaseMs, actualizadoEnMs: Date.now() });
}

/** Administradores con el reloj adelantado (para que el segundo plano también avance su mundo con su hora). */
export async function cuentasConDesfase(db: Firestore): Promise<readonly { readonly uid: string; readonly desfaseMs: number }[]> {
  const salida: { uid: string; desfaseMs: number }[] = [];
  for (const ref of await db.collection('administradores').listDocuments()) {
    const desfaseMs = await leerDesfase(db, ref.id);
    if (desfaseMs > 0) salida.push({ uid: ref.id, desfaseMs });
  }
  return salida;
}
