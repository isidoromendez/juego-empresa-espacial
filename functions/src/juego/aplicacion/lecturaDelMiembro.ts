/**
 * Reflexión periódica de los miembros (antes "lectura"; paso 8, etapa 4f). Se llama después de que el segundo plano
 * avanza un mundo: a cada gerente de un jugador se le pregunta al proveedor si le toca reflexionar (barato, sin IA) y,
 * si le toca, se lo despierta para que repase lo que le pasó. El proveedor valida y guarda lo que concluya; acá solo se
 * cuida el cupo de IA del miembro y se anotan en la bandeja los casos que ninguna familia cubre. Si el proveedor
 * falla o no hay cupo, la marca no avanza: se reintenta en la próxima pasada.
 */
import { MAX_LECTURAS_POR_MUNDO_Y_PASADA, HORA_MS } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { migrar, miembrosParaReflexionar } from '@light-delay/motor';
import { casoValido } from '@light-delay/personas';
import type { BandejaDeCasos } from '../puertos/bandejaDeCasos.js';
import type { Huella } from '../puertos/huella.js';
import type { Reflexionador } from '../puertos/reflexionador.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { type Dependencias, conCupo } from './ejecutarComando.js';
import { duenoDeCharla } from './charla.js';

export type DepsDeLectura = Pick<Dependencias, 'reloj' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'> & {
  /** Sin esto no hay reflexiones. */
  readonly reflexionador?: Reflexionador;
  /** Sin bandeja, los casos que no cubre ninguna familia simplemente no se anotan. */
  readonly bandeja?: BandejaDeCasos;
};

/** Hace las reflexiones que le tocan a un mundo. Devuelve cuántas se hicieron. Nunca tira: una falla es "no se hizo". */
export async function leerMundo(deps: DepsDeLectura, repo: RepositorioMundo, _huella: Huella, mundoId: string, ahoraMs: number): Promise<number> {
  const uid = uidDeMundo(mundoId);
  const reflexionador = deps.reflexionador;
  if (!reflexionador || !uid) return 0;
  let hechas = 0;
  try {
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const identidad = { clienteId: 'light-delay', mundoId };
    for (const personaId of miembrosParaReflexionar(migrar(guardado.guardado))) {
      if (hechas >= MAX_LECTURAS_POR_MUNDO_Y_PASADA) break;
      if (!(await reflexionador.reflexionDebida({ identidad, personaId, ahoraMs }).catch(() => false))) continue;
      const idempotencia = `reflexion-${mundoId}-${personaId}-${Math.floor(ahoraMs / HORA_MS)}`.slice(0, 64);
      const r = await conCupo(deps, uid, personaId, () => reflexionador.reflexionar({ identidad, personaId, idempotencia, ahoraMs, duenoId: duenoDeCharla }));
      if (!r?.hecha) continue; // sin cupo, o si falló: la marca no avanza
      hechas++;
      for (const c of r.casos) {
        const caso = casoValido(c); // lo que vuelve se valida otra vez contra el catálogo
        if (caso) await deps.bandeja?.registrar(caso, mundoId, ahoraMs).catch(() => false); // es una estadística: si falla, no rompe la reflexión
      }
    }
  } catch {
    // Una falla en la reflexión no frena el avance de los mundos.
  }
  return hechas;
}
