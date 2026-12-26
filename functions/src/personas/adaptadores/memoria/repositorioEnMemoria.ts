import type { FichaDelProveedor } from '@light-delay/personas';
import { MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { RegistroDeDespertar, RepositorioDePersonas, ResultadoDeMovimiento } from '../../puertos/repositorioDePersonas.js';

/** Adaptador en memoria: para los tests y el desarrollo sin Firebase. */
export class RepositorioDePersonasEnMemoria implements RepositorioDePersonas {
  readonly fichas = new Map<string, FichaDelProveedor>();
  readonly respuestas = new Map<string, { respuesta: unknown; enMs: number }>();
  readonly registros = new Map<string, RegistroDeDespertar[]>();

  readonly cuentas = new Map<string, { saldo: number; aplicadas: string[] }>();

  moverSaldo(mundoId: string, personaId: string, movimientoId: string, delta: number): Promise<ResultadoDeMovimiento> {
    const k = `${mundoId}/${personaId}`;
    const c = this.cuentas.get(k) ?? { saldo: 0, aplicadas: [] };
    if (c.aplicadas.includes(movimientoId)) return Promise.resolve('ya-estaba');
    if (c.saldo + delta < 0) return Promise.resolve('sin-saldo');
    this.cuentas.set(k, { saldo: c.saldo + delta, aplicadas: [...c.aplicadas, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
    return Promise.resolve('aplicado');
  }
  saldoDe(mundoId: string, personaId: string): Promise<number> {
    return Promise.resolve(this.cuentas.get(`${mundoId}/${personaId}`)?.saldo ?? 0);
  }

  leer(mundoId: string, personaId: string): Promise<FichaDelProveedor | undefined> {
    return Promise.resolve(this.fichas.get(`${mundoId}/${personaId}`));
  }
  guardar(mundoId: string, ficha: FichaDelProveedor): Promise<void> {
    this.fichas.set(`${mundoId}/${ficha.personaId}`, ficha);
    return Promise.resolve();
  }
  mundos(): Promise<readonly string[]> {
    return Promise.resolve([...new Set([...this.fichas.keys()].map((k) => k.split('/')[0]!))]);
  }
  listar(mundoId: string): Promise<readonly FichaDelProveedor[]> {
    return Promise.resolve([...this.fichas.entries()].filter(([k]) => k.startsWith(`${mundoId}/`)).map(([, f]) => f));
  }
  leerRespuesta(mundoId: string, clave: string): Promise<unknown | undefined> {
    return Promise.resolve(this.respuestas.get(`${mundoId}/${clave}`)?.respuesta);
  }
  guardarRespuesta(mundoId: string, clave: string, respuesta: unknown, enMs: number): Promise<void> {
    this.respuestas.set(`${mundoId}/${clave}`, { respuesta, enMs });
    return Promise.resolve();
  }
  registrarDespertar(mundoId: string, personaId: string, registro: RegistroDeDespertar): Promise<void> {
    const k = `${mundoId}/${personaId}`;
    this.registros.set(k, [...(this.registros.get(k) ?? []), registro]);
    return Promise.resolve();
  }
  contarDespertares(mundoId: string, personaId: string, desdeMs: number): Promise<number> {
    return Promise.resolve((this.registros.get(`${mundoId}/${personaId}`) ?? []).filter((r) => r.enMs >= desdeMs).length);
  }
  limpiar(mundoId: string, c: { registroMs: number; respuestasMs: number; terminadasMs: number }): Promise<number> {
    let n = 0;
    const prefijo = `${mundoId}/`;
    for (const [k, rs] of this.registros) {
      if (!k.startsWith(prefijo)) continue;
      const quedan = rs.filter((r) => r.enMs >= c.registroMs);
      n += rs.length - quedan.length;
      this.registros.set(k, quedan);
    }
    for (const [k, v] of this.respuestas) {
      if (!k.startsWith(prefijo) || v.enMs >= c.respuestasMs) continue;
      this.respuestas.delete(k);
      n++;
    }
    for (const [k, f] of this.fichas) {
      if (!k.startsWith(prefijo) || f.estado !== 'terminada' || (f.terminadaEnMs ?? Infinity) >= c.terminadasMs) continue;
      this.fichas.delete(k);
      this.registros.delete(k);
      n++;
    }
    return Promise.resolve(n);
  }
}
