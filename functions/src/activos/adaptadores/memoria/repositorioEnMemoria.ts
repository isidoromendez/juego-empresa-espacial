import { MAX_HISTORIAL_POR_UNIDAD, MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { EventoDeUnidad, Serie, Unidad } from '@light-delay/activos';
import type { RepositorioDeActivos, ResultadoDeCombustible } from '../../puertos/repositorioDeActivos.js';

/** Adaptador en memoria: para los tests y el desarrollo sin Firebase. */
export class RepositorioDeActivosEnMemoria implements RepositorioDeActivos {
  readonly seriesPorId = new Map<string, Serie>();
  readonly unidadesPorId = new Map<string, Unidad>();
  readonly aplicados = new Map<string, string[]>();

  existeElMundo(m: string): Promise<boolean> {
    return Promise.resolve([...this.seriesPorId.keys()].some((k) => k.startsWith(`${m}/`)));
  }
  crearSiFaltan(m: string, series: readonly Serie[], unidades: readonly Unidad[]): Promise<void> {
    for (const s of series) if (!this.seriesPorId.has(`${m}/${s.id}`)) this.seriesPorId.set(`${m}/${s.id}`, s);
    for (const u of unidades) if (!this.unidadesPorId.has(`${m}/${u.id}`)) this.unidadesPorId.set(`${m}/${u.id}`, u);
    return Promise.resolve();
  }
  serie(m: string, id: string): Promise<Serie | undefined> {
    return Promise.resolve(this.seriesPorId.get(`${m}/${id}`));
  }
  series(m: string): Promise<readonly Serie[]> {
    return Promise.resolve([...this.seriesPorId.entries()].filter(([k]) => k.startsWith(`${m}/`)).map(([, s]) => s));
  }
  unidad(m: string, id: string): Promise<Unidad | undefined> {
    return Promise.resolve(this.unidadesPorId.get(`${m}/${id}`));
  }
  unidades(m: string): Promise<readonly Unidad[]> {
    return Promise.resolve([...this.unidadesPorId.entries()].filter(([k]) => k.startsWith(`${m}/`)).map(([, u]) => u));
  }
  traspasar(m: string, id: string, nuevoDuenoId: string, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const u = this.unidadesPorId.get(`${m}/${id}`);
    if (!u) return Promise.resolve('no-existe');
    if (u.duenoId === nuevoDuenoId) return Promise.resolve('ya-estaba');
    this.unidadesPorId.set(`${m}/${id}`, { ...u, duenoId: nuevoDuenoId, historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) });
    return Promise.resolve('aplicado');
  }
  moverCombustible(m: string, id: string, movimientoId: string, deltaKg: number, capacidadKg: number, loQueHaya = false): Promise<ResultadoDeCombustible> {
    const k = `${m}/${id}`;
    const u = this.unidadesPorId.get(k);
    if (!u) return Promise.resolve('no-existe');
    const previos = this.aplicados.get(k) ?? [];
    if (previos.includes(movimientoId)) return Promise.resolve('ya-estaba');
    const delta = loQueHaya ? Math.max(deltaKg, -u.combustibleKg) : deltaKg;
    if (u.combustibleKg + delta < 0) return Promise.resolve('sin-combustible');
    if (u.combustibleKg + delta > capacidadKg) return Promise.resolve('sin-lugar');
    this.unidadesPorId.set(k, { ...u, combustibleKg: u.combustibleKg + delta });
    this.aplicados.set(k, [...previos, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA));
    return Promise.resolve('aplicado');
  }
  producir(m: string, id: string, movimientoId: string, kg: number, hastaMs: number): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const k = `${m}/${id}`;
    const u = this.unidadesPorId.get(k);
    if (!u) return Promise.resolve('no-existe');
    const previos = this.aplicados.get(k) ?? [];
    if (previos.includes(movimientoId)) return Promise.resolve('ya-estaba');
    this.unidadesPorId.set(k, { ...u, combustibleKg: u.combustibleKg + kg, reservaKg: Math.max(0, (u.reservaKg ?? 0) - kg), produccionAlMs: hastaMs });
    this.aplicados.set(k, [...previos, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA));
    return Promise.resolve('aplicado');
  }
  aplicarImprevisto(m: string, id: string, imprevistoId: string, cambios: { readonly condicion?: number; readonly escasezHastaMs?: number; readonly escasezPerdida?: number }, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const k = `${m}/${id}`;
    const u = this.unidadesPorId.get(k);
    if (!u) return Promise.resolve('no-existe');
    const previos = this.aplicados.get(k) ?? [];
    if (previos.includes(imprevistoId)) return Promise.resolve('ya-estaba');
    this.unidadesPorId.set(k, { ...u, ...(cambios.condicion !== undefined ? { condicion: cambios.condicion } : {}), ...(cambios.escasezHastaMs !== undefined ? { escasezHastaMs: cambios.escasezHastaMs, escasezPerdida: cambios.escasezPerdida ?? 0 } : {}), historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) });
    this.aplicados.set(k, [...previos, imprevistoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA));
    return Promise.resolve('aplicado');
  }
  transformar(m: string, id: string, cambioId: string, cambio: (u: Unidad) => Unidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const k = `${m}/${id}`;
    const u = this.unidadesPorId.get(k);
    if (!u) return Promise.resolve('no-existe');
    const previos = this.aplicados.get(k) ?? [];
    if (previos.includes(cambioId)) return Promise.resolve('ya-estaba');
    const nueva = cambio(u);
    this.unidadesPorId.set(k, { ...nueva, historial: nueva.historial.slice(-MAX_HISTORIAL_POR_UNIDAD) });
    this.aplicados.set(k, [...previos, cambioId].slice(-MAX_MOVIMIENTOS_POR_CUENTA));
    return Promise.resolve('aplicado');
  }
  asignarUsuario(m: string, id: string, usuarioId: string | undefined, evento: EventoDeUnidad): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    const u = this.unidadesPorId.get(`${m}/${id}`);
    if (!u) return Promise.resolve('no-existe');
    if (u.usuarioId === usuarioId) return Promise.resolve('ya-estaba');
    const { usuarioId: _viejo, ...resto } = u;
    void _viejo;
    this.unidadesPorId.set(`${m}/${id}`, { ...resto, ...(usuarioId ? { usuarioId } : {}), historial: [...u.historial, evento].slice(-MAX_HISTORIAL_POR_UNIDAD) });
    return Promise.resolve('aplicado');
  }
  mundos(): Promise<readonly string[]> {
    return Promise.resolve([...new Set([...this.seriesPorId.keys()].map((k) => k.split('/')[0]!))]);
  }
}
