import {
  type CambiosDelMundo,
  type ConsultaMundos,
  ConflictoDeEscritura,
  type MundoPendiente,
  type RegistroComando,
  type RepositorioMundo,
  type TransaccionMundo,
} from '../../puertos/repositorioMundo.js';

interface MundoEnMemoria {
  version: number;
  guardado: unknown;
  huellas: Record<string, string>;
  proyecciones: Map<string, unknown>;
  comandos: Map<string, RegistroComando>;
  anexos: unknown[];
  /** Anexos con ruta propia (por ejemplo los mensajes de un canal). */
  documentos: Map<string, unknown>;
  salida: unknown[];
  miembros: string[];
  meta: { proximoEventoMs?: number | null; ultimaAperturaMs?: number; avisosEnCola?: boolean; eventosSinEnrutar?: boolean };
}

/**
 * Repositorio en memoria para pruebas de los casos de uso (sin Firebase). Imita lo
 * que importa de Firestore: lecturas y escrituras en transacción, con control de
 * versión y reintento ante conflicto. Cuenta las escrituras para poder verificarlas.
 */
export class RepositorioEnMemoria implements RepositorioMundo, ConsultaMundos {
  readonly mundos = new Map<string, MundoEnMemoria>();
  escrituras = 0;
  intentos = 0;
  /** Si se define, se invoca antes de confirmar cada intento (para simular a otro proceso). */
  antesDeConfirmar: ((mundoId: string) => void) | undefined;

  crearMundo(mundoId: string, guardado: unknown): void {
    this.mundos.set(mundoId, {
      version: 0,
      guardado: structuredClone(guardado),
      huellas: {},
      proyecciones: new Map(),
      comandos: new Map(),
      anexos: [],
      documentos: new Map(),
      salida: [],
      miembros: [],
      meta: {},
    });
  }

  async mundosConEventosSinEnrutar(): Promise<readonly string[]> {
    return [...this.mundos.entries()].filter(([, m]) => m.meta.eventosSinEnrutar === true).map(([id]) => id);
  }

  async todosLosMundos(): Promise<readonly { readonly mundoId: string; readonly ultimaAperturaMs: number }[]> {
    return [...this.mundos.entries()].map(([mundoId, m]) => ({ mundoId, ultimaAperturaMs: m.meta.ultimaAperturaMs ?? 0 }));
  }

  async mundosConEventosVencidos(ahoraMs: number): Promise<readonly MundoPendiente[]> {
    const r: MundoPendiente[] = [];
    for (const [mundoId, m] of this.mundos) {
      const { proximoEventoMs, ultimaAperturaMs } = m.meta;
      if (typeof proximoEventoMs === 'number' && proximoEventoMs <= ahoraMs) {
        r.push({ mundoId, proximoEventoMs, ultimaAperturaMs: ultimaAperturaMs ?? 0 });
      }
    }
    return r;
  }

  /** Simula que otro proceso escribió el núcleo. */
  tocar(mundoId: string): void {
    const m = this.mundos.get(mundoId);
    if (m) m.version++;
  }

  async transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    for (let intento = 0; intento < 5; intento++) {
      this.intentos++;
      let m = this.mundos.get(mundoId);
      const versionLeida = m?.version;
      const existia = m !== undefined;
      let pendiente: CambiosDelMundo | undefined;
      const tx: TransaccionMundo = {
        leerMensajesRecientes: async (ruta, limite) =>
          [...(m?.documentos ?? [])]
            .filter(([r]) => r.startsWith(`${ruta}/`))
            .map(([, d]) => d as { de: 'jugador' | 'persona'; texto: string; visibleDesde: number; txMs?: number; deId?: string; deNombre?: string })
            .sort((a, b) => a.visibleDesde - b.visibleDesde)
            .slice(-limite)
            .map(({ de, texto, txMs, deId, deNombre }) => ({ de, texto, ...(txMs !== undefined ? { txMs } : {}), ...(deId ? { deId } : {}), ...(deNombre ? { deNombre } : {}) })),
        leerComando: async (id) => m?.comandos.get(id),
        leerNucleo: async () => (m ? { guardado: structuredClone(m.guardado), huellas: { ...m.huellas } } : undefined),
        guardar: async (cambios) => {
          pendiente = cambios;
        },
      };
      const resultado = await fn(tx);
      this.antesDeConfirmar?.(mundoId);
      if (pendiente) {
        const actual = this.mundos.get(mundoId);
        if (existia !== (actual !== undefined) || (actual && actual.version !== versionLeida)) continue; // otro proceso escribió: reintentar
        if (!actual) {
          this.crearMundo(mundoId, null);
          m = this.mundos.get(mundoId);
        }
        if (!m) throw new Error('inalcanzable');
        if (pendiente.miembros) m.miembros = [...pendiente.miembros];
        if (pendiente.meta) m.meta = { ...m.meta, ...pendiente.meta };
        m.version++;
        m.guardado = structuredClone(pendiente.nucleo);
        m.huellas = { ...pendiente.huellas };
        for (const e of pendiente.escribir) {
          m.proyecciones.set(e.ruta, structuredClone(e.datos));
          this.escrituras++;
        }
        for (const ruta of pendiente.borrar) {
          m.proyecciones.delete(ruta);
          this.escrituras++;
        }
        m.anexos.push(...structuredClone(pendiente.anexos));
        for (const a of pendiente.anexos) if (a.ruta) m.documentos.set(a.ruta, structuredClone(a.datos));
        m.salida.push(...structuredClone(pendiente.salida));
        m.comandos.set(pendiente.comando.idempotencia, structuredClone(pendiente.comando));
        this.escrituras += 2 + pendiente.anexos.length + pendiente.salida.length; // núcleo + comando + anexos + salida
      }
      return resultado;
    }
    throw new ConflictoDeEscritura();
  }
}
