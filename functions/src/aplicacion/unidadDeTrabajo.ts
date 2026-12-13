/**
 * Unidad de trabajo: una transacción por comando (docs/arquitectura-backend.md, sección 6).
 * Lee el núcleo, deja que el motor decida, y escribe todo junto: núcleo,
 * solo las proyecciones que cambiaron, anexos, bandeja de salida y el registro
 * del comando. Si el comando ya se procesó, devuelve su respuesta anterior sin
 * tocar nada (idempotencia). La operación del motor es pura, así que reintentar
 * por un conflicto es seguro.
 */
import { type Json, type Nucleo, guardable, migrar, proyectar } from '@light-delay/motor';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';

export interface ResultadoOperacion {
  readonly nucleo: Nucleo;
  readonly respuesta: Json;
  readonly anexos?: readonly Json[];
  readonly salida?: readonly Json[];
}

export interface PedidoUnidad {
  readonly mundoId: string;
  readonly idempotencia: string;
  /** Hora real del servidor, en ms. */
  readonly ahoraMs: number;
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
