import { type EstadoDePlataforma, type PuertoDePlataforma, PLATAFORMA_ACTIVA } from '../../puertos/plataforma.js';

export class PlataformaEnMemoria implements PuertoDePlataforma {
  estado: EstadoDePlataforma = PLATAFORMA_ACTIVA;
  fallidos: number[] = [];

  async leer(): Promise<EstadoDePlataforma> {
    return this.estado;
  }
  async detener(enMs: number, uid: string): Promise<EstadoDePlataforma> {
    if (this.estado.estado === 'detenida') return this.estado;
    this.estado = { estado: 'detenida', pausaAcumuladaMs: this.estado.pausaAcumuladaMs, detenidaEnMs: enMs, detenidaPor: uid };
    return this.estado;
  }
  async reanudar(enMs: number): Promise<EstadoDePlataforma> {
    if (this.estado.estado === 'activa') return this.estado;
    this.estado = { estado: 'activa', pausaAcumuladaMs: this.estado.pausaAcumuladaMs + Math.max(0, enMs - (this.estado.detenidaEnMs ?? enMs)) };
    return this.estado;
  }
  async fallidosDesde(desdeMs: number): Promise<number> {
    return this.fallidos.filter((f) => f >= desdeMs).length;
  }
  async anotarFallido(enMs: number): Promise<void> {
    this.fallidos.push(enMs);
  }
}
