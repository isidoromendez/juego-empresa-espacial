/**
 * El miembro despertado por su propio despertador (el parte: docs/arquitectura-miembros-y-modelos.md, 22.5). Se llama después de que el
 * segundo plano avanza un mundo: por cada miembro a quien le llegó la hora de su parte, se lo despierta **fuera de toda
 * transacción** y lo que propone se aplica con la unidad de trabajo, donde el motor lo valida (la IA propone, el motor
 * dispone). Los pedidos y las naves ya no pasan por acá: le llegan a quien le importan por la bandeja (`bandejaDespierta.ts`).
 * No hay regla de respaldo: si el despertar falla o no decide, sigue pendiente. Nunca tira.
 */
import { MAX_DESPERTARES_DE_GERENTE_POR_PASADA, type Funcion, type SalidaDeDespertar } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { type Criterios, type Nucleo, type ResultadoDeDecision, type TareaSumada, aceptarPedidoDespierto, aplicarParteDelMiembro, pedidosCumplibles, despertadoresPendientes, contactosSimulados, escribirAlContactoDespierto, hechosParaElParte, migrar } from '@light-delay/motor';
import { FUNCION_ACEPTAR_PEDIDO, catalogoDelContacto, catalogoDelPedido } from './accionesDelMundo.js';
import { FUNCION_ESCRIBIR_AL_CONTACTO, datosParaDecidir } from './datosParaDecidir.js';
import type { Despertador } from '../puertos/despertador.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import type { Dependencias } from './ejecutarComando.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { horaDeMensaje } from './charla.js';
import { anexosDeEventos } from './eventos.js';
import { mensajesAlChat } from './mensajesAlChat.js';
import { anexoDeNovedad } from './novedades.js';
import { ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type DepsDeGerente = Pick<Dependencias, 'reloj' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'> & {
  readonly despertador: Despertador;
  /** Lo que el dueño le dejó dicho a la persona (autonomía, monto máximo): lo lee el proveedor de su memoria; el motor lo usa para validar. Sin esto, no hay instrucciones. */
  readonly criteriosDe?: (mundoId: string, personaId: string, ahoraMs: number) => Promise<Criterios>;
  /** Lo que se notó de un candidato en la entrevista (sale de la ficha; nunca sus rasgos ni defectos). */
  readonly entrevistaDe?: (mundoId: string, personaId: string) => Promise<string | null>;
};

const CLIENTE = 'light-delay';

export { FUNCION_ACEPTAR_PEDIDO, FUNCION_ESPERAR_CARGA, FUNCION_MANDAR_DE_VUELTA } from './accionesDelMundo.js';

function textoDelParte(nucleo: Nucleo, empresaId: string, desdeMs: number, hastaMs: number, nota: string | undefined, ahoraMs: number, tambien: readonly TareaSumada[] = []): string {
  const cumplibles = pedidosCumplibles(nucleo, empresaId, ahoraMs);
  const contactos = contactosSimulados(nucleo).length ? ` Si te sirve, podés escribirle a un contacto con "${FUNCION_ESCRIBIR_AL_CONTACTO}". ${datosParaDecidir(nucleo, empresaId, ahoraMs, [FUNCION_ESCRIBIR_AL_CONTACTO]).join(' ')}` : '';
  const pedidos = cumplibles.length
    ? ` Pedidos abiertos que hoy se podrían cumplir (si te parece, aceptá uno con "aceptar-pedido"): ${cumplibles.slice(0, 5).map((p) => `${p.id} (${p.carga} de ${p.cliente}, ${p.kg} kg, a ${p.destino}, paga ${p.pago} créditos)`).join('; ')}.`
    : '';
  // Si se le sumaron tareas a este despertador (no había lugar para otro), las ve todas, cada una con la hora para la que la había pedido.
  const tareas = [...(nota ? [`"${nota}"`] : []), ...tambien.map((t) => `"${t.nota}" (la habías pedido para las ${horaDeMensaje(t.pedidaMs)})`)];
  const recordatorio = tareas.length ? ` Pediste que te despertaran para esto. Te anotaste: ${tareas.join('; ')}. Mirá si todavía se puede cumplir${tareas.length > 1 ? ' cada cosa' : ''}; si ya no se puede, avisale a tu jefe o jefa con tus palabras.` : '';
  return `Te toca mandarle tu parte a tu jefe o jefa.${recordatorio} ${hechosParaElParte(nucleo, empresaId, desdeMs, hastaMs)}${pedidos} Escribí el parte con tus palabras, del largo y con el detalle que te parezca (si no hay nada que contar, podés decirlo corto), y pedí que te despierten cuando quieras mandar el próximo.${contactos}`;
}

interface Trabajo {
  readonly clave: string;
  readonly personaId: string;
  readonly duenoId: string;
  readonly texto: string;
  readonly catalogo: Funcion[];
  readonly motivo?: 'despertador';
  /** Lo que el motor aplica con lo que propuso la persona (o `null` si no decidió nada). */
  readonly aplicar: (salida: SalidaDeDespertar, criterios: Criterios) => ((n: Nucleo) => ResultadoDeDecision) | null;
}

/** Despierta a los gerentes que tienen pedidos o naves esperando. Devuelve cuántas decisiones se aplicaron. */
export async function despertarGerentes(deps: DepsDeGerente, repo: RepositorioMundo, huella: Huella, mundoId: string, ahoraMs: number): Promise<number> {
  const uid = uidDeMundo(mundoId);
  if (!uid) return 0;
  let aplicadas = 0;
  try {
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const nucleo: Nucleo = migrar(guardado.guardado);
    const trabajos: Trabajo[] = [];
    for (const { personaId, empresaId, desdeMs, hastaMs, nota, tambien } of despertadoresPendientes(nucleo)) {
      trabajos.push({
        clave: `parte-${personaId}-${hastaMs}`.slice(0, 64),
        personaId,
        duenoId: empresaId,
        texto: textoDelParte(nucleo, empresaId, desdeMs, hastaMs, nota, ahoraMs, tambien),
        catalogo: [...(pedidosCumplibles(nucleo, empresaId, ahoraMs).length > 0 ? catalogoDelPedido(true) : []), ...(contactosSimulados(nucleo).length ? catalogoDelContacto() : [])],
        motivo: 'despertador',
        aplicar: (s, criterios) => {
          const texto = s.mensaje?.texto;
          const pedidoId = s.accion?.funcion === FUNCION_ACEPTAR_PEDIDO ? String(s.accion.argumentos['pedidoId'] ?? '') : '';
          const escribe = s.accion && s.accion.funcion === FUNCION_ESCRIBIR_AL_CONTACTO ? s.accion.argumentos : undefined;
          if (!texto && s.pideDespertarEnMs === undefined && !pedidoId && !escribe) return null; // no hizo nada: sigue pendiente
          return (n) => {
            const acepto = pedidoId ? aceptarPedidoDespierto(n, pedidoId, personaId, ahoraMs, criterios) : null;
            const aEscribir = escribe ? escribirAlContactoDespierto(acepto?.aplicada ? acepto.nucleo : n, empresaId, personaId, String(escribe['contactoId'] ?? ''), String(escribe['texto'] ?? ''), ahoraMs) : null;
            const base = aEscribir?.aplicada ? aEscribir.nucleo : acepto?.aplicada ? acepto.nucleo : n;
            const parte = aplicarParteDelMiembro(base, personaId, { ...(texto ? { texto } : {}), ...(s.pideDespertarEnMs !== undefined ? { proximoEnMs: s.pideDespertarEnMs } : {}), ...(acepto?.aplicada || aEscribir?.aplicada ? { hizoAlgo: true } : {}) }, ahoraMs);
            return { ...parte, salidas: [...(acepto?.aplicada ? acepto.salidas : []), ...(aEscribir?.aplicada ? aEscribir.salidas : []), ...parte.salidas] };
          };
        },
      });
    }
    for (const t of trabajos.slice(0, MAX_DESPERTARES_DE_GERENTE_POR_PASADA)) {
      const persona = nucleo.mundo.personas[t.personaId];
      if (!persona) continue;
      const dia = deps.reloj.ahora().toISOString().slice(0, 10);
      let porMiembro = false;
      let global = false;
      try {
        if (deps.cuota) {
          if (!(await deps.cuota.reservarDeMiembro(uid, dia, t.personaId, deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro))) continue;
          porMiembro = true;
          if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
            await deps.cuota.devolverDeMiembro(uid, dia, t.personaId).catch(() => undefined);
            continue;
          }
          global = true;
        }
        const salida = await deps.despertador.despertar({
          identidad: { clienteId: CLIENTE, mundoId },
          personaId: t.personaId,
          duenoId: t.duenoId,
          idempotencia: t.clave,
          ahoraMs,
          motivo: { tipo: 'despertador', origen: 'sistema' },
          novedades: [{ origen: 'sistema', texto: t.texto }],
          rol: persona.puesto,
          catalogo: t.catalogo,
        });
        const criterios = (await deps.criteriosDe?.(mundoId, t.personaId, ahoraMs).catch(() => undefined)) ?? {};
        const aplicar = t.aplicar(salida, criterios);
        if (!aplicar) continue; // no decidió: sigue esperando y se vuelve a mirar
        await ejecutarEnUnidad(repo, huella, {
          mundoId,
          idempotencia: t.clave,
          ahoraMs,
          operacion: (n) => {
            const r = aplicar(n);
            const anexos = r.salidas.flatMap((s, i) => {
              const a = anexoDeNovedad(s, ahoraMs, i, r.nucleo);
              return a ? [a] : [];
            });
            const eventos = anexosDeEventos(r.salidas, ahoraMs, r.nucleo);
            const chat = mensajesAlChat(r.nucleo, t.personaId, t.clave, ahoraMs, r.salidas);
            return { nucleo: r.nucleo, respuesta: { aplicada: r.aplicada, ...(r.motivo ? { motivo: r.motivo } : {}) }, anexos: [...anexos, ...eventos, ...chat.anexos], salida: chat.avisos, ...(eventos.length ? { eventosNuevos: true } : {}) };
          },
        });
        aplicadas++;
      } catch {
        if (global) await deps.cuota?.devolver(uid, dia).catch(() => undefined);
        if (porMiembro) await deps.cuota?.devolverDeMiembro(uid, dia, t.personaId).catch(() => undefined);
        // Una falla de un despertar no frena a los demás ni al avance de los mundos.
      }
    }
  } catch {
    // Una falla acá no frena el avance de los mundos.
  }
  return aplicadas;
}
