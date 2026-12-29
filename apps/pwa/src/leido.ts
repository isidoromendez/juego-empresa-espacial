/** Hasta qué mensaje leíste cada canal, en este dispositivo (como las tildes de lectura de un chat). */
const clave = (uid: string, canalId: string): string => `ld:leido:${uid}:${canalId}`;

export function leidoHasta(uid: string, canalId: string): number {
  try {
    const v = Number(localStorage.getItem(clave(uid, canalId)));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function marcarLeido(uid: string, canalId: string, ms: number): void {
  try {
    if (ms > leidoHasta(uid, canalId)) localStorage.setItem(clave(uid, canalId), String(ms));
  } catch {
    // Sin almacenamiento: solo se pierde la marca de leído.
  }
}
