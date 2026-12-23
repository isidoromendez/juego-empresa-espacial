/**
 * El gerente decide despertado (etapa 4: pedidos y naves en la Luna; docs/arquitectura-miembros-y-modelos.md, 22.5). Se llama después de que el
 * segundo plano avanza un mundo: por cada pedido que espera la decisión de un gerente, se lo despierta **fuera de toda
 * transacción** con el catálogo "aceptar-pedido", y lo que propone se aplica con la unidad de trabajo, donde el motor lo
 * valida (la IA propone, el motor dispone). No hay regla de respaldo: si el despertar falla o no decide, el pedido
 * sigue esperando y se vuelve a mirar en la próxima revisión. Nunca tira.
 */
import { MAX_DESPERTARES_DE_GERENTE_POR_PASADA, type Funcion, type SalidaDeDespertar } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { type Criterios, type DecisionDeNave, type DecisionDelGerente, type Nucleo, aplicarDecisionDeNave, aplicarDecisionDelGerente, aceptarPedidoDespierto, aplicarParteDelMiembro, conQueCumplirElPedido, pedidosCumplibles, despertadoresPendientes, hechosParaElParte, migrar, navesEsperandoAlGerente, origenDe, pedidosEsperandoAlGerente } from '@light-delay/motor';
import type { Despertador } from '../puertos/despertador.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import type { Dependencias } from './ejecutarComando.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import { anexosDeEventos } from './eventos.js';
import { anexoDeNovedad } from './novedades.js';
import { ejecutarEnUnidad } from './unidadDeTrabajo.js';

export type DepsDeGerente = Pick<Dependencias, 'reloj' | 'cuota' | 'cuotaDiariaIA' | 'cuotaDiariaIAPorMiembro'> & {
  readonly despertador: Despertador;
  /** Lo que el dueño le dejó dicho a la persona (autonomía, monto máximo): lo lee el proveedor de su memoria; el motor lo usa para validar. Sin esto, no hay instrucciones. */
  readonly criteriosDe?: (mundoId: string, personaId: string, ahoraMs: number) => Promise<Criterios>;
};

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

export const FUNCION_ESPERAR_CARGA = 'esperar-carga';
export const FUNCION_MANDAR_DE_VUELTA = 'mandar-de-vuelta';

function catalogoDeLaNave(): Funcion[] {
  return [
    { nombre: FUNCION_ESPERAR_CARGA, descripcion: 'Dejar la nave en la Luna esperando que aparezca una carga para traer de vuelta.', estado: 'disponible', parametros: { activoId: 'texto' } },
    { nombre: FUNCION_MANDAR_DE_VUELTA, descripcion: 'Mandar la nave vacía de vuelta a la Tierra, sin esperar más.', estado: 'disponible', parametros: { activoId: 'texto' } },
  ];
}

function textoDeLaNave(nucleo: Nucleo, activoId: string, desdeMs: number | undefined): string {
  const n = nucleo.mundo.activos[activoId];
  const horas = desdeMs === undefined ? null : Math.max(0, Math.round((nucleo.avanzadoHasta - desdeMs) / 3_600_000));
  return `La nave ${n?.matricula ?? activoId} (${activoId}) terminó de descargar en la Luna${horas === null ? '' : ` hace ${horas} horas`} y no tiene carga para traer de vuelta. Podés dejarla esperando una carga o mandarla vacía a la Tierra. Si no estás segura de qué conviene, preguntale a tu jefe o jefa.`;
}

function textoDelParte(nucleo: Nucleo, empresaId: string, desdeMs: number, hastaMs: number, nota: string | undefined, ahoraMs: number): string {
  const cumplibles = pedidosCumplibles(nucleo, empresaId, ahoraMs);
  const pedidos = cumplibles.length
    ? ` Pedidos abiertos que hoy se podrían cumplir (si te parece, aceptá uno con "aceptar-pedido"): ${cumplibles.slice(0, 5).map((p) => `${p.id} (${p.carga} de ${p.cliente}, ${p.kg} kg, a ${p.destino}, paga ${p.pago} créditos)`).join('; ')}.`
    : '';
  const recordatorio = nota ? ` Pediste que te despertaran para esto. Te anotaste: "${nota}".` : '';
  return `Te toca mandarle tu parte a tu jefe o jefa.${recordatorio} ${hechosParaElParte(nucleo, empresaId, desdeMs, hastaMs)}${pedidos} Escribí el parte con tus palabras, del largo y con el detalle que te parezca (si no hay nada que contar, podés decirlo corto), y pedí que te despierten cuando quieras mandar el próximo.`;
}

interface Trabajo {
  readonly clave: string;
  readonly personaId: string;
  readonly duenoId: string;
  readonly texto: string;
  readonly catalogo: Funcion[];
  readonly motivo?: 'despertador';
  /** Lo que el motor aplica con lo que propuso la persona (o `null` si no decidió nada). */
  readonly aplicar: (salida: SalidaDeDespertar, criterios: Criterios) => ((n: Nucleo) => ReturnType<typeof aplicarDecisionDelGerente>) | null;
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
    const ventana = Math.floor(ahoraMs / VENTANA_DE_CLAVE_MS);
    const trabajos: Trabajo[] = [];
    for (const { pedidoId, personaId } of pedidosEsperandoAlGerente(nucleo, ahoraMs)) {
      const pedido = nucleo.mundo.pedidos?.[pedidoId];
      if (!pedido) continue;
      trabajos.push({
        clave: `gerente-${pedidoId}-${personaId}-${ventana}`.slice(0, 64),
        personaId,
        duenoId: pedido.empresaId,
        texto: textoDelPedido(nucleo, pedidoId),
        catalogo: catalogoDelPedido(conQueCumplirElPedido(nucleo.mundo, pedidoId) !== null),
        aplicar: (s, criterios) => {
          const d = decisionDePedido(s, pedidoId);
          return d ? (n) => aplicarDecisionDelGerente(n, pedidoId, personaId, d, ahoraMs, criterios) : null;
        },
      });
    }
    for (const { activoId, personaId, desdeMs } of navesEsperandoAlGerente(nucleo)) {
      const nave = nucleo.mundo.activos[activoId];
      if (!nave) continue;
      trabajos.push({
        clave: `nave-${activoId}-${personaId}-${ventana}`.slice(0, 64),
        personaId,
        duenoId: nave.empresaId,
        texto: textoDeLaNave(nucleo, activoId, desdeMs),
        catalogo: catalogoDeLaNave(),
        aplicar: (s) => {
          const d = decisionDeNave(s, activoId);
          return d ? (n) => aplicarDecisionDeNave(n, activoId, personaId, d, ahoraMs) : null;
        },
      });
    }
    for (const { personaId, empresaId, desdeMs, hastaMs, nota } of despertadoresPendientes(nucleo)) {
      trabajos.push({
        clave: `parte-${personaId}-${hastaMs}`.slice(0, 64),
        personaId,
        duenoId: empresaId,
        texto: textoDelParte(nucleo, empresaId, desdeMs, hastaMs, nota, ahoraMs),
        catalogo: pedidosCumplibles(nucleo, empresaId, ahoraMs).length > 0 ? catalogoDelPedido(true) : [],
        motivo: 'despertador',
        aplicar: (s, criterios) => {
          const texto = s.mensaje?.texto;
          const pedidoId = s.accion?.funcion === FUNCION_ACEPTAR_PEDIDO ? String(s.accion.argumentos['pedidoId'] ?? '') : '';
          if (!texto && s.pideDespertarEnMs === undefined && !pedidoId) return null; // no hizo nada: sigue pendiente
          return (n) => {
            const acepto = pedidoId ? aceptarPedidoDespierto(n, pedidoId, personaId, ahoraMs, criterios) : null;
            const base = acepto?.aplicada ? acepto.nucleo : n;
            const parte = aplicarParteDelMiembro(base, personaId, { ...(texto ? { texto } : {}), ...(s.pideDespertarEnMs !== undefined ? { proximoEnMs: s.pideDespertarEnMs } : {}), ...(acepto?.aplicada ? { hizoAlgo: true } : {}) }, ahoraMs);
            return { ...parte, salidas: [...(acepto?.aplicada ? acepto.salidas : []), ...parte.salidas] };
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
          motivo: t.motivo === 'despertador' ? { tipo: 'despertador', origen: 'sistema' } : { tipo: 'cambio-en-su-area', origen: 'sistema' },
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
            return { nucleo: r.nucleo, respuesta: { aplicada: r.aplicada, ...(r.motivo ? { motivo: r.motivo } : {}) }, anexos: [...anexos, ...eventos], ...(eventos.length ? { eventosNuevos: true } : {}) };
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

/** Lo que propuso la persona sobre una nave, en lo que el motor entiende. */
function decisionDeNave(salida: SalidaDeDespertar, activoId: string): DecisionDeNave | null {
  if (salida.accion) {
    if (salida.accion.argumentos['activoId'] !== activoId) return null;
    if (salida.accion.funcion === FUNCION_ESPERAR_CARGA) return { decision: 'esperar' };
    if (salida.accion.funcion === FUNCION_MANDAR_DE_VUELTA) return { decision: 'volver' };
    return null;
  }
  if (salida.preguntaAlDueno) return { decision: 'consultar', texto: salida.preguntaAlDueno.pregunta };
  return null;
}

/** Lo que propuso la persona, en lo que el motor entiende. Una acción que no es la del catálogo no cuenta. */
function decisionDePedido(salida: SalidaDeDespertar, pedidoId: string): DecisionDelGerente | null {
  if (salida.accion) {
    if (salida.accion.funcion === FUNCION_ACEPTAR_PEDIDO && salida.accion.argumentos['pedidoId'] === pedidoId) return { decision: 'aceptar' };
    return null;
  }
  if (salida.preguntaAlDueno) return { decision: 'consultar', texto: salida.preguntaAlDueno.pregunta };
  return null;
}
