import type { FichaDelProveedor } from '@light-delay/personas';
import type { RegistroDeDespertar, RepositorioDePersonas } from '../../puertos/repositorioDePersonas.js';

/** Adaptador en memoria: para los tests y el desarrollo sin Firebase. */
export class RepositorioDePersonasEnMemoria implements RepositorioDePersonas {
  readonly fichas = new Map<string, FichaDelProveedor>();
  readonly respuestas = new Map<string, { respuesta: unknown; enMs: number }>();
  readonly registros = new Map<string, RegistroDeDespertar[]>();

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
