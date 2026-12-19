/**
 * Conecta el repositorio del juego con el proveedor de personas (etapa 3c; docs/arquitectura-miembros-y-modelos.md, 22.4).
 * Es la única pieza que conoce a los dos módulos.
 * - Al leer el núcleo, lo que es de la persona (nombre, rasgos, defectos, relaciones, memoria, historial) se toma del
 *   proveedor; si el proveedor todavía no la tiene, queda lo que traía el núcleo.
 * - Al terminar la transacción con éxito, las personas que el proveedor todavía no tiene se crean allá (y a las que ya
 *   tiene solo se les suman las relaciones nuevas: el resto de su ficha es suyo y nadie lo pisa desde el juego).
 * - Los hechos que el motor deja constancia (`hechosPendientes`) se llevan al historial del proveedor y se sacan del
 *   mundo: al leer (por si quedaron de antes) y después de confirmar. Cada envío es idempotente (misma clave, mismo lote).
 * El núcleo conserva su copia de rasgos, defectos y relaciones hasta que se creen las personas por el proveedor (etapa 4g).
 * Limitación conocida: lo que pasa al proveedor ocurre después de confirmar la transacción, no dentro de ella.
 */
import { createHash } from 'node:crypto';
import { MAX_HECHOS_POR_EVOLUCION, type HechoClaro } from '@light-delay/contrato';
import type { HechoPendiente, Persona } from '@light-delay/motor';
import { describirRelacion, historialVacio, memoriaVacia, type FichaDelProveedor } from '@light-delay/personas';
import type { CambiosDelMundo, ConsultaMundos, MundoPendiente, RepositorioMundo, TransaccionMundo } from '../juego/puertos/repositorioMundo.js';
import type { RepositorioDePersonas } from '../personas/puertos/repositorioDePersonas.js';

interface Datos {
  personas?: Record<string, Persona>;
  hechosPendientes?: readonly HechoPendiente[];
  memorias?: Record<string, FichaDelProveedor['memoria']>;
  historiales?: Record<string, FichaDelProveedor['historial']>;
}
type Guardado = { version: number; nucleo: { mundo: Datos } };

/** Lo único que esta pieza le pide al proveedor para llevar los hechos: la operación `evolucionar` del contrato. */
export interface Evolucionador {
  evolucionar(entrada: unknown): Promise<void>;
}

export class RepositorioConProveedor implements RepositorioMundo, ConsultaMundos {
  constructor(
    private readonly base: RepositorioMundo & Partial<ConsultaMundos>,
    private readonly personas: RepositorioDePersonas,
    private readonly ahora: () => number,
    private readonly evolucionador?: Evolucionador,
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
    if (final) {
      await this.copiar(mundoId, final);
      await this.llevarHechos(mundoId, final.hechosPendientes ?? []).catch(() => undefined); // si falla, los hechos siguen esperando en el mundo
    }
    return resultado;
  }

  private async componer(mundoId: string, g: Guardado): Promise<Guardado> {
    const mundo = g.nucleo?.mundo;
    if (!mundo?.personas) return g;
    // Lo que quedó esperando se lleva ahora; lo que no se pudo llevar sigue esperando.
    const sinLlevar = await this.llevarHechos(mundoId, mundo.hechosPendientes ?? []).catch(() => mundo.hechosPendientes ?? []);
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
    const resto = Object.fromEntries(Object.entries(mundo).filter(([k]) => k !== 'hechosPendientes'));
    return { ...g, nucleo: { ...g.nucleo, mundo: { ...resto, ...(sinLlevar.length ? { hechosPendientes: sinLlevar } : {}), personas, memorias, historiales } } };
  }

  /** Lleva los hechos al historial de cada persona. Devuelve los que no se pudieron llevar (la persona todavía no existe o el proveedor falló). */
  private async llevarHechos(mundoId: string, pendientes: readonly HechoPendiente[]): Promise<readonly HechoPendiente[]> {
    if (!this.evolucionador || pendientes.length === 0) return pendientes;
    const sinLlevar: HechoPendiente[] = [];
    const porPersona = new Map<string, HechoPendiente[]>();
    for (const h of pendientes) porPersona.set(h.personaId, [...(porPersona.get(h.personaId) ?? []), h]);
    for (const [personaId, hechos] of porPersona) {
      try {
        for (let i = 0; i < hechos.length; i += MAX_HECHOS_POR_EVOLUCION) {
          const lote = hechos.slice(i, i + MAX_HECHOS_POR_EVOLUCION);
          const hechosClaros: HechoClaro[] = lote.map((h) => ({ enMs: h.enMs, clase: h.clase, area: h.area, ...(h.sujeto ? { sujeto: h.sujeto } : {}) }));
          const clave = `h-${createHash('sha256').update(JSON.stringify([personaId, hechosClaros])).digest('hex').slice(0, 40)}`;
          await this.evolucionador.evolucionar({ identidad: { clienteId: 'light-delay', mundoId }, personaId, idempotencia: clave, ahoraMs: this.ahora(), hechos: [], hechosClaros });
        }
      } catch {
        sinLlevar.push(...hechos);
      }
    }
    return sinLlevar;
  }

  /** Crea en el proveedor a las personas que todavía no tiene y suma las relaciones nuevas; nada más: lo demás de la ficha es del proveedor. */
  private async copiar(mundoId: string, mundo: Datos): Promise<void> {
    const ahoraMs = this.ahora();
    for (const p of Object.values(mundo.personas ?? {})) {
      const previa = await this.personas.leer(mundoId, p.id);
      if (!previa) {
        await this.personas.guardar(mundoId, {
          personaId: p.id,
          nombre: p.nombre,
          estado: 'activa',
          creadaEnMs: ahoraMs,
          rasgos: p.rasgos,
          defectos: p.defectos,
          relaciones: p.relaciones,
          memoria: mundo.memorias?.[p.id] ?? memoriaVacia(p.id),
          historial: mundo.historiales?.[p.id] ?? historialVacio(p.id),
        });
        continue;
      }
      const nuevas = Object.entries(p.relaciones).filter(([clave]) => !(clave in previa.relaciones));
      if (nuevas.length) await this.personas.guardar(mundoId, { ...previa, relaciones: { ...previa.relaciones, ...Object.fromEntries(nuevas) } });
    }
  }
}
