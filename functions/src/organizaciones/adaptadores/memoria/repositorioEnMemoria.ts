import { MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';
import type { RepositorioDeOrganizaciones, ResultadoDeCaja } from '../../puertos/repositorioDeOrganizaciones.js';

/** Adaptador en memoria: para los tests y el desarrollo sin Firebase. */
export class RepositorioDeOrganizacionesEnMemoria implements RepositorioDeOrganizaciones {
  readonly organizaciones = new Map<string, Organizacion>();
  readonly aplicadas = new Map<string, string[]>();

  existeElMundo(mundoId: string): Promise<boolean> {
    return Promise.resolve([...this.organizaciones.keys()].some((k) => k.startsWith(`${mundoId}/`)));
  }
  crearSiFaltan(mundoId: string, organizaciones: readonly Organizacion[]): Promise<void> {
    for (const o of organizaciones) if (!this.organizaciones.has(`${mundoId}/${o.id}`)) this.organizaciones.set(`${mundoId}/${o.id}`, o);
    return Promise.resolve();
  }
  leer(mundoId: string, id: string): Promise<Organizacion | undefined> {
    return Promise.resolve(this.organizaciones.get(`${mundoId}/${id}`));
  }
  listar(mundoId: string): Promise<readonly Organizacion[]> {
    return Promise.resolve([...this.organizaciones.entries()].filter(([k]) => k.startsWith(`${mundoId}/`)).map(([, o]) => o));
  }
  moverCaja(mundoId: string, id: string, movimientoId: string, delta: number, permiteDescubierto: boolean): Promise<ResultadoDeCaja> {
    const k = `${mundoId}/${id}`;
    const o = this.organizaciones.get(k);
    if (!o) return Promise.resolve('no-existe');
    const previas = this.aplicadas.get(k) ?? [];
    if (previas.includes(movimientoId)) return Promise.resolve('ya-estaba');
    if (!permiteDescubierto && o.caja + delta < 0) return Promise.resolve('sin-saldo');
    this.organizaciones.set(k, { ...o, caja: o.caja + delta });
    this.aplicadas.set(k, [...previas, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA));
    return Promise.resolve('aplicado');
  }
  mundos(): Promise<readonly string[]> {
    return Promise.resolve([...new Set([...this.organizaciones.keys()].map((k) => k.split('/')[0]!))]);
  }
}
