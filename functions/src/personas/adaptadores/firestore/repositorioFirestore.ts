/**
 * Proveedor de personas sobre Firestore (Admin SDK).
 * - `proveedorPersonas/{mundoId}/personas/{personaId}`: `{ datos (texto JSON de la ficha), estado, terminadaEnMs? }`.
 *   Una persona por documento: la ficha está acotada por los topes (memoria, historial), muy lejos de 1 MiB.
 * - `.../personas/{personaId}/cuenta/saldo`: `{ saldo, aplicadas }`: la plata de la persona, con los ids de lo último aplicado (idempotencia). No se poda con la persona: la plata se conserva.
 * - `.../personas/{personaId}/registro/{auto}`: un registro por despertar (auditoría; se poda).
 * - `proveedorPersonas/{mundoId}/idempotencia/{clave}`: `{ respuesta (texto JSON), enMs }` (se poda).
 * Solo lo toca el servidor: las reglas lo cierran a los clientes.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { FichaDelProveedor } from '@light-delay/personas';
import { MAX_MOVIMIENTOS_POR_CUENTA } from '@light-delay/contrato';
import type { RegistroDeDespertar, RepositorioDePersonas, ResultadoDeMovimiento } from '../../puertos/repositorioDePersonas.js';

const LOTE = 400;

export class RepositorioDePersonasFirestore implements RepositorioDePersonas {
  constructor(private readonly db: Firestore) {}

  private personas(m: string) {
    return this.db.collection(`proveedorPersonas/${m}/personas`);
  }
  private idem(m: string) {
    return this.db.collection(`proveedorPersonas/${m}/idempotencia`);
  }

  private cuenta(m: string, p: string) {
    return this.personas(m).doc(p).collection('cuenta').doc('saldo');
  }
  async moverSaldo(m: string, p: string, movimientoId: string, delta: number): Promise<ResultadoDeMovimiento> {
    const ref = this.cuenta(m, p);
    return this.db.runTransaction(async (tx) => {
      const d = await tx.get(ref);
      const saldo = d.exists ? Number(d.get('saldo')) : 0;
      const aplicadas = d.exists ? (d.get('aplicadas') as string[]) : [];
      if (aplicadas.includes(movimientoId)) return 'ya-estaba' as const;
      if (saldo + delta < 0) return 'sin-saldo' as const;
      tx.set(ref, { saldo: saldo + delta, aplicadas: [...aplicadas, movimientoId].slice(-MAX_MOVIMIENTOS_POR_CUENTA) });
      return 'aplicado' as const;
    });
  }
  async saldoDe(m: string, p: string): Promise<number> {
    const d = await this.cuenta(m, p).get();
    return d.exists ? Number(d.get('saldo')) : 0;
  }

  async leer(m: string, p: string): Promise<FichaDelProveedor | undefined> {
    const d = await this.personas(m).doc(p).get();
    return d.exists ? (JSON.parse(String(d.get('datos'))) as FichaDelProveedor) : undefined;
  }
  async guardar(m: string, f: FichaDelProveedor): Promise<void> {
    await this.personas(m)
      .doc(f.personaId)
      .set({ datos: JSON.stringify(f), estado: f.estado, ...(f.terminadaEnMs !== undefined ? { terminadaEnMs: f.terminadaEnMs } : {}) });
  }
  async mundos(): Promise<readonly string[]> {
    return (await this.db.collection('proveedorPersonas').listDocuments()).map((d) => d.id);
  }
  async listar(m: string): Promise<readonly FichaDelProveedor[]> {
    const q = await this.personas(m).get();
    return q.docs.map((d) => JSON.parse(String(d.get('datos'))) as FichaDelProveedor);
  }
  async leerRespuesta(m: string, clave: string): Promise<unknown | undefined> {
    const d = await this.idem(m).doc(clave).get();
    return d.exists ? JSON.parse(String(d.get('respuesta'))) : undefined;
  }
  async guardarRespuesta(m: string, clave: string, respuesta: unknown, enMs: number): Promise<void> {
    await this.idem(m).doc(clave).set({ respuesta: JSON.stringify(respuesta), enMs });
  }
  async registrarDespertar(m: string, p: string, r: RegistroDeDespertar): Promise<void> {
    await this.personas(m).doc(p).collection('registro').add({ ...r, funcionPropuesta: r.funcionPropuesta ?? null });
  }
  async contarDespertares(m: string, p: string, desdeMs: number): Promise<number> {
    const q = await this.personas(m).doc(p).collection('registro').where('enMs', '>=', desdeMs).count().get();
    return q.data().count;
  }

  async limpiar(m: string, c: { registroMs: number; respuestasMs: number; terminadasMs: number }): Promise<number> {
    let n = 0;
    const borrar = async (refs: readonly FirebaseFirestore.DocumentReference[]) => {
      for (let i = 0; i < refs.length; i += LOTE) {
        const b = this.db.batch();
        for (const r of refs.slice(i, i + LOTE)) b.delete(r);
        await b.commit();
      }
      n += refs.length;
    };
    await borrar((await this.idem(m).where('enMs', '<', c.respuestasMs).get()).docs.map((d) => d.ref));
    const personas = await this.personas(m).get();
    for (const p of personas.docs) {
      await borrar((await p.ref.collection('registro').where('enMs', '<', c.registroMs).get()).docs.map((d) => d.ref));
    }
    for (const p of (await this.personas(m).where('terminadaEnMs', '<', c.terminadasMs).get()).docs) {
      await borrar((await p.ref.collection('registro').get()).docs.map((d) => d.ref));
      await borrar([p.ref]);
    }
    return n;
  }
}
