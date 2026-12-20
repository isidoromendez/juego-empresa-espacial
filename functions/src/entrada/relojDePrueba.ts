import type { Firestore } from 'firebase-admin/firestore';
import type { Reloj } from '../juego/puertos/reloj.js';

/**
 * Cuentas de prueba: las únicas que pueden adelantar el reloj de su mundo (para probar viajes y esperas sin esperar).
 * (propuesta) Lista en el código, como `MUNDOS_PERMITIDOS` de `tools/leer-firestore.mjs`; pasa a la app de administración (idea 10).
 */
export const UIDS_DE_PRUEBA: readonly string[] = ['wsZfs0Z7BdhLqWuwc2kAcgkEkcb2'];

export const esCuentaDePrueba = (uid: string): boolean => UIDS_DE_PRUEBA.includes(uid);

/** El desfase de cada cuenta de prueba vive en `usuarios/{uid}/prueba/reloj` (lo escribe solo el servidor; la PWA y las reglas lo leen). */
export const rutaDelDesfase = (uid: string): string => `usuarios/${uid}/prueba/reloj`;

/** Reloj del sistema más un desfase: el tiempo del mundo de una cuenta de prueba. */
export class RelojConDesfase implements Reloj {
  constructor(private desfaseMs = 0) {}
  ahora(): Date {
    return new Date(Date.now() + this.desfaseMs);
  }
  get desfase(): number {
    return this.desfaseMs;
  }
  sumar(ms: number): void {
    this.desfaseMs += ms;
  }
}

/** Desfase de esa cuenta; 0 si no es de prueba o nunca adelantó el reloj. */
export async function leerDesfase(db: Firestore, uid: string): Promise<number> {
  if (!esCuentaDePrueba(uid)) return 0;
  const d = await db.doc(rutaDelDesfase(uid)).get();
  const v = d.get('desfaseMs');
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0;
}

export async function guardarDesfase(db: Firestore, uid: string, desfaseMs: number): Promise<void> {
  await db.doc(rutaDelDesfase(uid)).set({ desfaseMs, actualizadoEnMs: Date.now() });
}

/** Cuentas de prueba con el reloj adelantado (para que el segundo plano también avance su mundo con su hora). */
export async function cuentasConDesfase(db: Firestore): Promise<readonly { readonly uid: string; readonly desfaseMs: number }[]> {
  const salida: { uid: string; desfaseMs: number }[] = [];
  for (const uid of UIDS_DE_PRUEBA) {
    const desfaseMs = await leerDesfase(db, uid);
    if (desfaseMs > 0) salida.push({ uid, desfaseMs });
  }
  return salida;
}
