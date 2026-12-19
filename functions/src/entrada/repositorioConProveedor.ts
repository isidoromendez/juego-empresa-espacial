/**
 * Conecta el repositorio del juego con el proveedor de personas (etapa 3c; docs/arquitectura-miembros-y-modelos.md, 22.4).
 * Es la única pieza que conoce a los dos módulos.
 * - Al leer el núcleo, lo que es de la persona (nombre, rasgos, defectos, relaciones, memoria, historial) se toma del
 *   proveedor; si el proveedor todavía no la tiene, queda lo que traía el núcleo.
 * - Al terminar la transacción con éxito, se copia al proveedor el estado final de todas las personas.
 * El núcleo conserva su copia: es el respaldo hasta que el proveedor se confirme (después se la saca, etapa 4).
 * Limitación conocida: la copia al proveedor ocurre después de confirmar la transacción, no dentro de ella.
 */
import type { Persona } from '@light-delay/motor';
import { describirRelacion, historialVacio, memoriaVacia, type FichaDelProveedor } from '@light-delay/personas';
import type { CambiosDelMundo, ConsultaMundos, MundoPendiente, RepositorioMundo, TransaccionMundo } from '../juego/puertos/repositorioMundo.js';
import type { RepositorioDePersonas } from '../personas/puertos/repositorioDePersonas.js';

interface Datos {
  personas?: Record<string, Persona>;
  memorias?: Record<string, FichaDelProveedor['memoria']>;
  historiales?: Record<string, FichaDelProveedor['historial']>;
}
type Guardado = { version: number; nucleo: { mundo: Datos } };

export class RepositorioConProveedor implements RepositorioMundo, ConsultaMundos {
  constructor(
    private readonly base: RepositorioMundo & Partial<ConsultaMundos>,
    private readonly personas: RepositorioDePersonas,
    private readonly ahora: () => number,
  ) {}

  mundosConEventosVencidos(ahoraMs: number): Promise<readonly MundoPendiente[]> {
    if (!this.base.mundosConEventosVencidos) throw new Error('El repositorio base no consulta mundos.');
    return this.base.mundosConEventosVencidos(ahoraMs);
  }

  async transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    let final: Datos | undefined;
    const resultado = await this.base.transaccion(mundoId, async (tx) => {
      final = undefined;
      const envuelta: TransaccionMundo = {
        leerMensajesRecientes: (r, l) => tx.leerMensajesRecientes(r, l),
        leerComando: (i) => tx.leerComando(i),
        leerNucleo: async () => {
          const leido = await tx.leerNucleo();
          if (!leido) return leido;
          return { ...leido, guardado: await this.componer(mundoId, leido.guardado as Guardado) };
        },
        guardar: (c: CambiosDelMundo) => {
          final = (c.nucleo.nucleo as unknown as { mundo: Datos }).mundo;
          return tx.guardar(c);
        },
      };
      return fn(envuelta);
    });
    if (final) await this.copiar(mundoId, final);
    return resultado;
  }

  private async componer(mundoId: string, g: Guardado): Promise<Guardado> {
    const mundo = g.nucleo?.mundo;
    if (!mundo?.personas) return g;
    const personas: Record<string, Persona> = { ...mundo.personas };
    const memorias = { ...(mundo.memorias ?? {}) };
    const historiales = { ...(mundo.historiales ?? {}) };
    for (const id of Object.keys(personas)) {
      const f = await this.personas.leer(mundoId, id);
      if (!f) continue;
      const actual = personas[id]!;
      const relacion = actual.empresaId ? f.relaciones[actual.empresaId] : undefined;
      personas[id] = { ...actual, nombre: f.nombre, rasgos: f.rasgos, defectos: f.defectos, relaciones: f.relaciones, trato: relacion ? [...describirRelacion(relacion)] : [] };
      memorias[id] = f.memoria;
      historiales[id] = f.historial;
    }
    return { ...g, nucleo: { ...g.nucleo, mundo: { ...mundo, personas, memorias, historiales } } };
  }

  private async copiar(mundoId: string, mundo: Datos): Promise<void> {
    const ahoraMs = this.ahora();
    for (const p of Object.values(mundo.personas ?? {})) {
      const previa = await this.personas.leer(mundoId, p.id);
      await this.personas.guardar(mundoId, {
        personaId: p.id,
        nombre: p.nombre,
        estado: previa?.estado ?? 'activa',
        creadaEnMs: previa?.creadaEnMs ?? ahoraMs,
        ...(previa?.terminadaEnMs !== undefined ? { terminadaEnMs: previa.terminadaEnMs } : {}),
        rasgos: p.rasgos,
        defectos: p.defectos,
        relaciones: p.relaciones,
        memoria: mundo.memorias?.[p.id] ?? memoriaVacia(p.id),
        historial: mundo.historiales?.[p.id] ?? historialVacio(p.id),
      });
    }
  }
}


