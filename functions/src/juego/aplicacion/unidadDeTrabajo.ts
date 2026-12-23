/**
 * Unidad de trabajo: una transacción por comando (docs/arquitectura-backend.md, sección 6).
 * Lee el núcleo, deja que el motor decida, y escribe todo junto: núcleo,
 * solo las proyecciones que cambiaron, anexos, bandeja de salida y el registro
 * del comando. Si el comando ya se procesó, devuelve su respuesta anterior sin
 * tocar nada (idempotencia). La operación del motor es pura, así que reintentar
 * por un conflicto es seguro.
 */
import { type Json, type Nucleo, guardable, migrar, proximoEventoDelMundo, proyectar } from '@light-delay/motor';
import type { Huella } from '../puertos/huella.js';
import type { Anexo, RepositorioMundo } from '../puertos/repositorioMundo.js';

export interface ResultadoOperacion {
  readonly nucleo: Nucleo;
  readonly respuesta: Json;
  readonly anexos?: readonly Anexo[];
  readonly salida?: readonly Json[];
  /** La operación dejó eventos nuevos en el registro: el router de la bandeja tiene que mirar este mundo. */
  readonly eventosNuevos?: boolean;
}

export interface PedidoUnidad {
  readonly mundoId: string;
  readonly idempotencia: string;
  /** Hora real del servidor, en ms. */
  readonly ahoraMs: number;
  /** `true` si es una persona abriendo la app: marca la última apertura (la hibernación cuenta desde acá). */
  readonly apertura?: boolean;
  readonly operacion: (nucleo: Nucleo) => ResultadoOperacion;
}

export interface RespuestaUnidad {
  readonly respuesta: Json;
  /** `true` si el comando ya se había procesado y no se hizo nada de nuevo. */
  readonly repetido: boolean;
}

export class MundoInexistente extends Error {
  constructor(readonly mundoId: string) {
    super(`No existe el mundo ${mundoId}`);
    this.name = 'MundoInexistente';
  }
}

export async function ejecutarEnUnidad(
  repo: RepositorioMundo,
  huella: Huella,
  pedido: PedidoUnidad,
): Promise<RespuestaUnidad> {
  return repo.transaccion(pedido.mundoId, async (tx) => {
    const previo = await tx.leerComando(pedido.idempotencia);
    if (previo) return { respuesta: previo.respuesta, repetido: true };

    const leido = await tx.leerNucleo();
    if (!leido) throw new MundoInexistente(pedido.mundoId);

    const resultado = pedido.operacion(migrar(leido.guardado));

    const huellas: Record<string, string> = {};
    const escribir = [];
    for (const p of proyectar(resultado.nucleo)) {
      const h = huella(JSON.stringify(p.datos));
      huellas[p.ruta] = h;
      if (leido.huellas[p.ruta] !== h) escribir.push(p);
    }
    const borrar = Object.keys(leido.huellas).filter((ruta) => !(ruta in huellas));

    await tx.guardar({
      nucleo: guardable(resultado.nucleo),
      meta: {
        proximoEventoMs: proximoEventoDelMundo(resultado.nucleo),
        ...(pedido.apertura ? { ultimaAperturaMs: pedido.ahoraMs } : {}),
        ...(resultado.salida?.length ? { avisosEnCola: true } : {}),
        ...(resultado.eventosNuevos ? { eventosSinEnrutar: true } : {}),
      },
      huellas,
      escribir,
      borrar,
      anexos: resultado.anexos ?? [],
      salida: resultado.salida ?? [],
      comando: { idempotencia: pedido.idempotencia, respuesta: resultado.respuesta, procesadoEn: pedido.ahoraMs },
    });
    return { respuesta: resultado.respuesta, repetido: false };
  });
}

export interface PedidoCreacion {
  readonly mundoId: string;
  readonly idempotencia: string;
  readonly ahoraMs: number;
  readonly miembros: readonly string[];
  readonly nucleo: Nucleo;
  readonly respuesta: Json;
  /** Documentos extra al crear (por ejemplo, la plantilla del rubro). */
  readonly anexos?: readonly Anexo[];
}

/**
 * Crea un mundo en una transacción. Si el comando ya se procesó, o el mundo ya
 * existe (por ejemplo, otro intento con otra clave), no toca nada y devuelve la respuesta.
 */
export async function crearEnUnidad(repo: RepositorioMundo, huella: Huella, pedido: PedidoCreacion): Promise<RespuestaUnidad> {
  return repo.transaccion(pedido.mundoId, async (tx) => {
    const previo = await tx.leerComando(pedido.idempotencia);
    if (previo) return { respuesta: previo.respuesta, repetido: true };
    if (await tx.leerNucleo()) return { respuesta: pedido.respuesta, repetido: true };

    const huellas: Record<string, string> = {};
    const escribir = proyectar(pedido.nucleo);
    for (const p of escribir) huellas[p.ruta] = huella(JSON.stringify(p.datos));
    await tx.guardar({
      nucleo: guardable(pedido.nucleo),
      miembros: pedido.miembros,
      meta: { proximoEventoMs: proximoEventoDelMundo(pedido.nucleo), ultimaAperturaMs: pedido.ahoraMs },
      huellas,
      escribir,
      borrar: [],
      anexos: pedido.anexos ?? [],
      salida: [],
      comando: { idempotencia: pedido.idempotencia, respuesta: pedido.respuesta, procesadoEn: pedido.ahoraMs },
    });
    return { respuesta: pedido.respuesta, repetido: false };
  });
}
