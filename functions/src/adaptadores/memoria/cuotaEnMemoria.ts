import type { CuotaIA } from '../../puertos/cuotaIA.js';

export class CuotaEnMemoria implements CuotaIA {
  readonly usos = new Map<string, number>();
  async reservar(uid: string, dia: string, limite: number): Promise<boolean> {
    const k = `${uid}/${dia}`;
    const n = this.usos.get(k) ?? 0;
    if (n >= limite) return false;
    this.usos.set(k, n + 1);
    return true;
  }
  async devolver(uid: string, dia: string): Promise<void> {
    const k = `${uid}/${dia}`;
    this.usos.set(k, Math.max(0, (this.usos.get(k) ?? 0) - 1));
  }
}
