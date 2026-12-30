import { type DecisionDeBandeja, type EntradaDeBandeja, type Evento } from '@light-delay/contrato';
import type { BandejaDeEventos, CacheDeClasificacion, EntradaDeCache, ResultadoDeEnrutar } from '../../puertos/bandejaDeEventos.js';

/** La bandeja y el caché en memoria, para pruebas de los casos de uso (sin Firebase). */
export class BandejaDeEventosEnMemoria implements BandejaDeEventos, CacheDeClasificacion {
  private readonly eventos = new Map<string, { evento: Evento; enrutado: boolean }>();
  private readonly entradas = new Map<string, EntradaDeBandeja>();
  readonly decisiones: DecisionDeBandeja[] = [];
  private readonly cache = new Map<string, EntradaDeCache>();
  /** Cuántas veces se guardó el caché (para verificar que se usó). */
  guardadosDeCache = 0;

  /** Para armar el escenario de una prueba: deja eventos en la bandeja general. */
  registrar(mundoId: string, ...eventos: readonly Evento[]): void {
    for (const e of eventos) this.eventos.set(`${mundoId}/${e.id}`, { evento: e, enrutado: false });
  }

  async eventosSinEnrutar(mundoId: string, limite: number): Promise<readonly Evento[]> {
    return [...this.eventos.entries()]
      .filter(([k, v]) => k.startsWith(`${mundoId}/`) && !v.enrutado)
      .map(([, v]) => v.evento)
      .sort((a, b) => a.enMs - b.enMs || a.id.localeCompare(b.id))
      .slice(0, limite);
  }

  async entregar(mundoId: string, r: ResultadoDeEnrutar): Promise<void> {
    for (const e of r.entradas) this.entradas.set(`${mundoId}/${e.personaId}/${e.eventoId}`, structuredClone(e));
    this.decisiones.push(...structuredClone([...r.decisiones]));
    for (const id of r.enrutados) {
      const x = this.eventos.get(`${mundoId}/${id}`);
      if (x) x.enrutado = true;
    }
  }

  async entradasDe(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]> {
    return [...this.entradas.entries()]
      .filter(([k, e]) => k.startsWith(`${mundoId}/${personaId}/`) && e.enMs > desdeMs)
      .map(([, e]) => e)
      .sort((a, b) => a.enMs - b.enMs || a.eventoId.localeCompare(b.eventoId))
      .slice(0, limite);
  }

  private readonly vistas = new Map<string, number>();

  private sinVer(mundoId: string, personaId: string, desdeMs: number): EntradaDeBandeja[] {
    const visto = Math.max(desdeMs, this.vistas.get(`${mundoId}/${personaId}`) ?? -1);
    return [...this.entradas.entries()]
      .filter(([k, e]) => k.startsWith(`${mundoId}/${personaId}/`) && e.enrutadaEnMs > visto)
      .map(([, e]) => e)
      .sort((a, b) => a.enrutadaEnMs - b.enrutadaEnMs || a.eventoId.localeCompare(b.eventoId));
  }

  async miembrosConEntradasSinVer(mundoId: string, limite: number): Promise<readonly string[]> {
    const ids = new Set([...this.entradas.keys()].filter((k) => k.startsWith(`${mundoId}/`)).map((k) => k.split('/')[1]!));
    return [...ids].filter((p) => this.sinVer(mundoId, p, -1).length > 0).sort().slice(0, limite);
  }

  async entradasSinVer(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]> {
    return this.sinVer(mundoId, personaId, desdeMs).slice(0, limite);
  }

  readonly motivos = new Map<string, string>();

  async anotarMotivoSinDespertar(mundoId: string, personaId: string, motivo: string | null, enMs: number): Promise<void> {
    if (motivo === null) this.motivos.delete(`${mundoId}/${personaId}`);
    else this.motivos.set(`${mundoId}/${personaId}`, `${motivo.slice(0, 300)} (${new Date(enMs).toISOString()})`);
  }

  async motivosSinDespertar(mundoId: string, limite: number): Promise<Readonly<Record<string, string>>> {
    const conEntradas = new Set(await this.miembrosConEntradasSinVer(mundoId, limite));
    return Object.fromEntries([...this.motivos.entries()].filter(([k]) => k.startsWith(`${mundoId}/`) && conEntradas.has(k.split('/')[1]!)).map(([k, v]) => [k.split('/')[1]!, v]));
  }

  async marcarVistas(mundoId: string, personaId: string, hastaMs: number): Promise<void> {
    const k = `${mundoId}/${personaId}`;
    this.vistas.set(k, Math.max(hastaMs, this.vistas.get(k) ?? -1));
  }

  async leer(mundoId: string, tipo: string): Promise<EntradaDeCache | undefined> {
    return this.cache.get(`${mundoId}/${tipo}`);
  }

  async guardar(mundoId: string, tipo: string, entrada: EntradaDeCache): Promise<void> {
    this.guardadosDeCache++;
    this.cache.set(`${mundoId}/${tipo}`, structuredClone(entrada));
  }
}
