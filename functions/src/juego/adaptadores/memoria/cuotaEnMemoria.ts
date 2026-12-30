import type { CuotaIA } from '../../puertos/cuotaIA.js';
import type { TipoTrabajoIA, UsoIA } from '../../puertos/modeloIA.js';

export class CuotaEnMemoria implements CuotaIA {
  readonly usos = new Map<string, number>();
  readonly registros: { uid: string; dia: string; tarea: TipoTrabajoIA; uso: UsoIA }[] = [];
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
  async reservarDeMiembro(uid: string, dia: string, personaId: string, limite: number): Promise<boolean> {
    const k = `${uid}/${dia}/${personaId}`;
    const n = this.usos.get(k) ?? 0;
    if (n >= limite) return false;
    this.usos.set(k, n + 1);
    return true;
  }
  async devolverDeMiembro(uid: string, dia: string, personaId: string): Promise<void> {
    const k = `${uid}/${dia}/${personaId}`;
    this.usos.set(k, Math.max(0, (this.usos.get(k) ?? 0) - 1));
  }
  async reiniciarMiembros(uid: string, dia: string): Promise<void> {
    for (const k of [...this.usos.keys()]) if (k.startsWith(`${uid}/${dia}/`)) this.usos.delete(k);
  }
  async registrar(uid: string, dia: string, tarea: TipoTrabajoIA, uso: UsoIA): Promise<void> {
    this.registros.push({ uid, dia, tarea, uso });
  }
}
