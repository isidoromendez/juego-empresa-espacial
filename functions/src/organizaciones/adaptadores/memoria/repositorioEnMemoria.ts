import { type Acuerdo, MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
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
  ponerPolitica(mundoId: string, id: string, politica: NonNullable<Organizacion['politica']>): Promise<void> {
    const k = `${mundoId}/${id}`;
    const o = this.organizaciones.get(k);
    if (o) this.organizaciones.set(k, { ...o, politica: { ...o.politica, ...politica } });
    return Promise.resolve();
  }
  readonly acuerdosPorId = new Map<string, Acuerdo>();
  crearAcuerdo(mundoId: string, acuerdo: Acuerdo): Promise<boolean> {
    const k = `${mundoId}/${acuerdo.id}`;
    if (this.acuerdosPorId.has(k)) return Promise.resolve(false);
    this.acuerdosPorId.set(k, acuerdo);
    return Promise.resolve(true);
  }
  acuerdos(mundoId: string): Promise<readonly Acuerdo[]> {
    return Promise.resolve([...this.acuerdosPorId.entries()].filter(([k]) => k.startsWith(`${mundoId}/`)).map(([, a]) => a));
  }
  actualizarAcuerdo(mundoId: string, acuerdo: Acuerdo): Promise<void> {
    if (this.acuerdosPorId.has(`${mundoId}/${acuerdo.id}`)) this.acuerdosPorId.set(`${mundoId}/${acuerdo.id}`, acuerdo);
    return Promise.resolve();
  }
  cambiarEstadoDeAcuerdo(mundoId: string, id: string, estado: Acuerdo['estado']): Promise<void> {
    const a = this.acuerdosPorId.get(`${mundoId}/${id}`);
    if (a) this.acuerdosPorId.set(`${mundoId}/${id}`, { ...a, estado });
    return Promise.resolve();
  }
  mundos(): Promise<readonly string[]> {
    return Promise.resolve([...new Set([...this.organizaciones.keys()].map((k) => k.split('/')[0]!))]);
  }
}
