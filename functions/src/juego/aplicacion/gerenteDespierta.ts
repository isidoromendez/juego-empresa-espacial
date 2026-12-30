/**
 * El miembro despertado por su propio despertador (el parte: docs/arquitectura-miembros-y-modelos.md, 22.5). Se llama después de que el
 * segundo plano avanza un mundo: por cada miembro a quien le llegó la hora de su parte, se lo despierta **fuera de toda
 * transacción** y lo que propone se aplica con la unidad de trabajo, donde el motor lo valida (la IA propone, el motor
 * dispone). Los pedidos y las naves ya no pasan por acá: le llegan a quien le importan por la bandeja (`bandejaDespierta.ts`).
 * No hay regla de respaldo: si el despertar falla, sigue pendiente; si se lo despierta y no tiene nada que hacer, el despertador se da por atendido. Nunca tira.
 */
import { MAX_DESPERTARES_DE_GERENTE_POR_PASADA, type Funcion, type SalidaDeDespertar } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { type Criterios, type Nucleo, type ResultadoDeDecision, type TareaSumada, aplicarParteDelMiembro, pedidosCumplibles, despertadoresPendientes, contactosSimulados, hechosParaElParte, migrar } from '@light-delay/motor';
import { entrevistasDe, esMensajeParaCompanero } from './accionesDelMundo.js';
import { FUNCION_ESCRIBIR_AL_CONTACTO, datosParaDecidir } from './datosParaDecidir.js';
import type { BandejaDeEventos } from '../puertos/bandejaDeEventos.js';
import type { Despertador } from '../puertos/despertador.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import type { Dependencias } from './ejecutarComando.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { horaDeMensaje, situacionDeLaEmpresa } from './charla.js';
import { MARCO_DEL_ROL } from './marcoDelRol.js';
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
  readonly novedades: readonly string[];
  readonly catalogo: Funcion[];
  readonly motivo?: 'despertador';
  /** Lo que el motor aplica con lo que propuso la persona (o `null` si no decidió nada). */
  readonly aplicar: (salida: SalidaDeDespertar, criterios: Criterios) => ((n: Nucleo) => ResultadoDeDecision) | null;
}

/** Despierta a los gerentes que tienen pedidos o naves esperando. Devuelve cuántas decisiones se aplicaron. */
export async function despertarGerentes(deps: DepsDeGerente, repo: RepositorioMundo, huella: Huella, mundoId: string, ahoraMs: number, bandeja?: Pick<BandejaDeEventos, 'anotarMotivoSinDespertar'>): Promise<number> {
  const uid = uidDeMundo(mundoId);
  if (!uid) return 0;
  let aplicadas = 0;
  try {
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const nucleo: Nucleo = migrar(guardado.guardado);
    const trabajos: Trabajo[] = [];
    for (const { personaId, empresaId, desdeMs, hastaMs, nota, tambien } of despertadoresPendientes(nucleo)) {
      // En su parte (y en el seguimiento de lo que le pidió el jefe) ve las mismas funciones que en la charla: puede seguir con lo que quedó pendiente.
      const situacion = situacionDeLaEmpresa(nucleo, empresaId, ahoraMs, await entrevistasDe(nucleo, empresaId, deps.entrevistaDe, mundoId), [], personaId);
      trabajos.push({
        clave: `parte-${personaId}-${hastaMs}`.slice(0, 64),
        personaId,
        duenoId: empresaId,
        novedades: [textoDelParte(nucleo, empresaId, desdeMs, hastaMs, nota, ahoraMs, tambien), situacion.texto, ...situacion.datos].filter(Boolean).map((t) => t.slice(0, 1900)),
        catalogo: situacion.catalogo,
        motivo: 'despertador',
        aplicar: (s, criterios) => {
          const paraCompanero = !s.accion && esMensajeParaCompanero(s, Object.values(nucleo.mundo.personas).filter((q) => q.empresaId === empresaId && !q.candidatura), personaId);
          const texto = paraCompanero ? undefined : (s.preguntaAlDueno?.pregunta ?? s.mensaje?.texto);
          const actuar = situacion.aplicar(s, personaId, ahoraMs, criterios);
          if (!texto && s.pideDespertarEnMs === undefined && !actuar && s.accion) return null; // intentó algo que no se pudo armar: sigue pendiente
          if (!texto && s.pideDespertarEnMs === undefined && !actuar) return (n) => aplicarParteDelMiembro(n, personaId, { sinNada: true }, ahoraMs); // despertado y sin nada que hacer: como una persona, da el despertador por atendido (no se lo reintenta cada minuto gastando cupo)
          return (n) => {
            const hecha = actuar?.(n);
            const base = hecha?.aplicada ? hecha.nucleo : n;
            const parte = aplicarParteDelMiembro(base, personaId, { ...(texto ? { texto } : {}), ...(s.pideDespertarEnMs !== undefined ? { proximoEnMs: s.pideDespertarEnMs } : {}), ...(hecha?.aplicada ? { hizoAlgo: true } : {}) }, ahoraMs);
            return { ...parte, salidas: [...(hecha?.aplicada ? hecha.salidas : []), ...parte.salidas] };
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
          if (!(await deps.cuota.reservarDeMiembro(uid, dia, t.personaId, deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro))) {
            await bandeja?.anotarMotivoSinDespertar(mundoId, t.personaId, `No se lo despierta: ya gastó su cupo diario de ${deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro} llamadas a la IA`, ahoraMs).catch(() => undefined);
            continue;
          }
          porMiembro = true;
          if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
            await deps.cuota.devolverDeMiembro(uid, dia, t.personaId).catch(() => undefined);
            await bandeja?.anotarMotivoSinDespertar(mundoId, t.personaId, 'No se lo despierta: se agotó el cupo diario de llamadas a la IA del jugador', ahoraMs).catch(() => undefined);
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
          novedades: t.novedades.map((texto) => ({ origen: 'sistema' as const, texto })),
          rol: persona.puesto,
          catalogo: t.catalogo,
          instruccionesDelJuego: MARCO_DEL_ROL,
        });
        const criterios = (await deps.criteriosDe?.(mundoId, t.personaId, ahoraMs).catch(() => undefined)) ?? {};
        const aplicar = t.aplicar(salida, criterios);
        if (!aplicar) continue;
        await bandeja?.anotarMotivoSinDespertar(mundoId, t.personaId, null, ahoraMs).catch(() => undefined);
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
