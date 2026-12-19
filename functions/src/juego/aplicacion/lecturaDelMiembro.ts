/**
 * Lectura periódica con IA (paso 8; propuesta). Se llama después de que el segundo plano avanza un mundo:
 * si a un miembro le toca leer (`miembrosParaLeer`), se pide la lectura a la IA **fuera de toda transacción** y el
 * resultado se aplica con la unidad de trabajo, con una clave de idempotencia que sale del mundo, el miembro y hasta
 * qué hecho se leyó. Si la IA no contesta o no hay cupo, la marca NO avanza: se reintenta en la próxima pasada.
 * Cuenta contra el cupo de IA del miembro (el mismo que el chat).
 */
import { uidDeMundo } from '@light-delay/modelo';
import { type Json, MAX_LECTURAS_POR_MUNDO_Y_PASADA, type Nucleo, aplicarLectura, hastaDeLectura, migrar, miembrosParaLeer } from '@light-delay/motor';
import { casoValido } from '@light-delay/personas';
import type { BandejaDeCasos } from '../puertos/bandejaDeCasos.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { type Dependencias, llamarModelo } from './ejecutarComando.js';
import { EsquemaLectura, FORMATO_LECTURA, sistemaDeLectura, usuarioParaLectura } from './contextoIA.js';
import { ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type DepsDeLectura = Pick<Dependencias, 'reloj' | 'modelo' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'> & {
  /** Sin bandeja, los casos que no cubre ninguna familia simplemente no se anotan. */
  readonly bandeja?: BandejaDeCasos;
};

const aJson = (x: unknown): Json => JSON.parse(JSON.stringify(x)) as Json;

/** Hace las lecturas que le tocan a un mundo. Devuelve cuántas se aplicaron. Nunca tira: una falla es "no se leyó". */
export async function leerMundo(deps: DepsDeLectura, repo: RepositorioMundo, huella: Huella, mundoId: string, ahoraMs: number): Promise<number> {
  const uid = uidDeMundo(mundoId);
  if (!deps.modelo || !uid) return 0;
  let hechas = 0;
  try {
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const nucleo: Nucleo = migrar(guardado.guardado);
    for (const personaId of miembrosParaLeer(nucleo, ahoraMs).slice(0, MAX_LECTURAS_POR_MUNDO_Y_PASADA)) {
      const hastaMs = hastaDeLectura(nucleo, personaId);
      const pedido = { tarea: 'lectura' as const, sistema: sistemaDeLectura(), usuario: usuarioParaLectura(nucleo, personaId), esquema: EsquemaLectura, limiteTokensSalida: 400, formatoJson: FORMATO_LECTURA };
      const r = await llamarModelo(deps, uid, pedido, personaId);
      if (!r) continue; // sin IA o sin cupo: la marca no avanza
      const unidad = await ejecutarEnUnidad(repo, huella, {
        mundoId,
        idempotencia: `lectura-${mundoId}-${personaId}-${hastaMs}`,
        ahoraMs,
        operacion: (n) => {
          const res = aplicarLectura(n, personaId, r.salida.propuestas, hastaMs, ahoraMs);
          return {
            nucleo: res.nucleo,
            // Los casos van en la respuesta guardada: si el comando se repite, se vuelven a anotar sin volver a leer (y la bandeja cuenta cada mundo una vez).
            respuesta: { aplicadas: res.aplicadas.length, rechazadas: res.rechazadas.length, casos: aJson(res.casos) },
            anexos: [{ datos: { tipo: 'uso-ia', enMs: ahoraMs, tarea: 'lectura', personaId, uso: aJson(r.uso), aplicadas: aJson(res.aplicadas), rechazadas: aJson(res.rechazadas) } }],
          };
        },
      });
      hechas++;
      const casos = (unidad.respuesta as { casos?: unknown } | null)?.casos;
      for (const c of Array.isArray(casos) ? casos : []) {
        const caso = casoValido(c as Record<string, unknown>); // lo guardado se vuelve a validar contra el catálogo
        if (caso) await deps.bandeja?.registrar(caso, mundoId, ahoraMs).catch(() => false); // es una estadística: si falla, no rompe la lectura
      }
    }
  } catch {
    // Una falla en la lectura no frena el avance de los mundos.
  }
  return hechas;
}
