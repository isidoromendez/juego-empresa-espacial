/**
 * El gerente decide despertado (etapa 4; docs/arquitectura-miembros-y-modelos.md, 22.5). Se llama después de que el
 * segundo plano avanza un mundo: por cada pedido que espera la decisión de un gerente, se lo despierta **fuera de toda
 * transacción** con el catálogo "aceptar-pedido", y lo que propone se aplica con la unidad de trabajo, donde el motor lo
 * valida (la IA propone, el motor dispone). No hay regla de respaldo: si el despertar falla o no decide, el pedido
 * sigue esperando y se vuelve a mirar en la próxima revisión. Nunca tira.
 */
import { MAX_DESPERTARES_DE_GERENTE_POR_PASADA, type Funcion, type SalidaDeDespertar } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { type DecisionDelGerente, type Nucleo, aplicarDecisionDelGerente, conQueCumplirElPedido, migrar, origenDe, pedidosEsperandoAlGerente } from '@light-delay/motor';
import type { Despertador } from '../puertos/despertador.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import type { Dependencias } from './ejecutarComando.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { anexoDeNovedad } from './novedades.js';
import { ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type DepsDeGerente = Pick<Dependencias, 'reloj' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'> & { readonly despertador: Despertador };

/** Cada cuánto se renueva la clave del despertar: el mismo pedido puede volver a despertar al gerente pasado este lapso. */
const VENTANA_DE_CLAVE_MS = 6 * 3_600_000;
const CLIENTE = 'light-delay';

export const FUNCION_ACEPTAR_PEDIDO = 'aceptar-pedido';

function catalogoDelPedido(disponible: boolean): Funcion[] {
  return [
    {
      nombre: FUNCION_ACEPTAR_PEDIDO,
      descripcion: 'Aceptar el pedido ahora y mandar la nave y el piloto libres a cumplirlo.',
      estado: disponible ? 'disponible' : 'no-disponible',
      ...(disponible ? {} : { motivoNoDisponible: 'No hay nave y piloto libres.' }),
      parametros: { pedidoId: 'texto' },
    },
  ];
}

function textoDelPedido(nucleo: Nucleo, pedidoId: string): string {
  const p = nucleo.mundo.pedidos?.[pedidoId];
  if (!p) return `Hay un pedido nuevo (${pedidoId}).`;
  const horas = Math.max(0, Math.round((p.venceMs - nucleo.avanzadoHasta) / 3_600_000));
  return `Entró el pedido ${p.id}: ${p.carga} de ${p.cliente}, ${p.kg} kg, de ${origenDe(p)} a ${p.destino}, paga ${p.pago} créditos y vence en ${horas} horas. Hay una nave y un piloto libres para cumplirlo. Si te parece conveniente, aceptalo; si no estás segura de que sea lo que tu jefe o jefa querría, preguntale.`;
}

/** Despierta a los gerentes que tienen pedidos esperando. Devuelve cuántas decisiones se aplicaron. */
export async function despertarGerentes(deps: DepsDeGerente, repo: RepositorioMundo, huella: Huella, mundoId: string, ahoraMs: number): Promise<number> {
  const uid = uidDeMundo(mundoId);
  if (!uid) return 0;
  let aplicadas = 0;
  try {
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const nucleo: Nucleo = migrar(guardado.guardado);
    for (const { pedidoId, personaId } of pedidosEsperandoAlGerente(nucleo, ahoraMs).slice(0, MAX_DESPERTARES_DE_GERENTE_POR_PASADA)) {
      const persona = nucleo.mundo.personas[personaId];
      const pedido = nucleo.mundo.pedidos?.[pedidoId];
      if (!persona || !pedido) continue;
      const ventana = Math.floor(ahoraMs / VENTANA_DE_CLAVE_MS);
      const clave = `gerente-${pedidoId}-${personaId}-${ventana}`.slice(0, 64);
      const dia = deps.reloj.ahora().toISOString().slice(0, 10);
      let porMiembro = false;
      let global = false;
      try {
        if (deps.cuota) {
          if (!(await deps.cuota.reservarDeMiembro(uid, dia, personaId, deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro))) continue;
          porMiembro = true;
          if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
            await deps.cuota.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
            continue;
          }
          global = true;
        }
        const salida = await deps.despertador.despertar({
          identidad: { clienteId: CLIENTE, mundoId },
          personaId,
          duenoId: pedido.empresaId,
          idempotencia: clave,
          ahoraMs,
          motivo: { tipo: 'cambio-en-su-area', origen: 'sistema' },
          novedades: [{ origen: 'sistema', texto: textoDelPedido(nucleo, pedidoId) }],
          rol: persona.puesto,
          catalogo: catalogoDelPedido(conQueCumplirElPedido(nucleo.mundo, pedidoId) !== null),
        });
        const decision = decisionDe(salida, pedidoId);
        if (!decision) continue; // no decidió: el pedido sigue esperando y se vuelve a mirar
        await ejecutarEnUnidad(repo, huella, {
          mundoId,
          idempotencia: clave,
          ahoraMs,
          operacion: (n) => {
            const r = aplicarDecisionDelGerente(n, pedidoId, personaId, decision, ahoraMs);
            const anexos = r.salidas.flatMap((s, i) => {
              const a = anexoDeNovedad(s, ahoraMs, i, r.nucleo);
              return a ? [a] : [];
            });
            return { nucleo: r.nucleo, respuesta: { aplicada: r.aplicada, ...(r.motivo ? { motivo: r.motivo } : {}) }, anexos };
          },
        });
        aplicadas++;
      } catch {
        if (global) await deps.cuota?.devolver(uid, dia).catch(() => undefined);
        if (porMiembro) await deps.cuota?.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
        // Una falla de un despertar no frena a los demás ni al avance de los mundos.
      }
    }
  } catch {
    // Una falla acá no frena el avance de los mundos.
  }
  return aplicadas;
}

/** Lo que propuso la persona, en lo que el motor entiende. Una acción que no es la del catálogo no cuenta. */
function decisionDe(salida: SalidaDeDespertar, pedidoId: string): DecisionDelGerente | null {
  if (salida.accion) {
    if (salida.accion.funcion === FUNCION_ACEPTAR_PEDIDO && salida.accion.argumentos['pedidoId'] === pedidoId) return { decision: 'aceptar' };
    return null;
  }
  if (salida.preguntaAlDueno) return { decision: 'consultar', texto: salida.preguntaAlDueno.pregunta };
  return null;
}
