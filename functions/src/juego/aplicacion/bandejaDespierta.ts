/**
 * El miembro se despierta por lo que le llegó a su bandeja (docs/arquitectura-miembros-y-modelos.md, sección 23, etapa 5,
 * propuesta). Se llama después de que el router puso entradas: por cada miembro con entradas sin ver, se lo despierta
 * **fuera de toda transacción** con lo que le llegó y el motivo de cada cosa. Qué hace con eso es cosa suya (según su
 * puesto, personalidad y relación con el dueño): no hacer nada, decirle algo al jefe, preguntarle, o ajustar lo que le
 * importa que le avisen. Lo que dice se aplica con la unidad de trabajo; los intereses los aplica el proveedor.
 * Si lo que le llegó trata de una cosa sobre la que el motor tiene acciones (un pedido que se puede cumplir, una nave esperando), se
 * le ofrecen esas acciones (`accionesDelMundo.ts`): quién actúa lo decide cada miembro según su puesto y su personalidad, y si duda de
 * su alcance le consulta al dueño; el motor solo valida que sea de la empresa y que siga siendo posible (etapa 6b-2).
 * No hay regla de respaldo: si nadie actúa, el recordatorio del reloj vuelve a poner el hecho en la bandeja.
 * Nunca tira: una falla deja las entradas sin ver para la próxima pasada (hasta 6 horas).
 */
import { MAX_DESPERTARES_DE_BANDEJA_POR_PASADA, MAX_ENTRADAS_POR_DESPERTAR_DE_BANDEJA, MAX_ESPERA_DE_DESPERTAR_DE_BANDEJA_MS, type EntradaDeBandeja } from '@light-delay/contrato';
import { uidDeMundo } from '@light-delay/modelo';
import { type Criterios, type Nucleo, type ResultadoDeDecision, agendarDespertadorPropio, aplicarMensajeDeMiembro, migrar } from '@light-delay/motor';
import type { BandejaDeEventos } from '../puertos/bandejaDeEventos.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { CONFIGURACION_POR_DEFECTO } from './configuracion.js';
import type { DepsDeGerente } from './gerenteDespierta.js';
import { entrevistasDe, esMensajeParaCompanero } from './accionesDelMundo.js';
import { recordatorioDePromesas, situacionDeLaEmpresa } from './charla.js';
import { MARCO_DEL_ROL } from './marcoDelRol.js';
import { anexosDeEventos } from './eventos.js';
import { anexoDeNovedad } from './novedades.js';
import { mensajesAlChat } from './mensajesAlChat.js';
import { ejecutarEnUnidad } from './unidadDeTrabajo.js';

const CLIENTE = 'light-delay';

export const INSTRUCCIONES_DE_BANDEJA = [
  MARCO_DEL_ROL,
  'Te despertaron porque te llegó algo de lo que te importa que te avisen. Cada novedad dice qué pasó y por qué te llegó.',
  'Mirá la situación completa: si hay algo que la empresa necesita y está a tu alcance (un pedido que no se puede cumplir por falta de nave, piloto o combustible, plata por conseguir, gente por contratar), encargate ahora con una "accion" en vez de esperar a que te lo pidan. Solo si de verdad no hace falta nada, si no es de tu puesto o si ya lo estás resolviendo, no contestes nada. Si lo que falta lo resuelve otra persona de tu equipo (plata, combustible, naves, gente), no se lo cuentes al jefe o jefa: escribile directo a esa persona con la acción de escribir a un compañero. Si te parece, podés contarle algo a tu jefe o jefa con "mensaje" (para el jefe: su id es el de la empresa).',
  'Podés ajustar lo que te importa que te avisen: "anotarInteres" para que te avisen de algo que estás esperando (con "venceEnDias" si es por un tiempo) y "bajarInteres" con el id para dejar de esperar algo que ya pasó. Solo se pueden bajar los "propio".',
].join('\n');

/** Lo que se le cuenta al miembro de cada entrada: qué pasó y por qué le importa. */
export function textoDeEntrada(e: EntradaDeBandeja): string {
  return `${e.texto} (te llegó porque te importa: "${e.motivo}")`;
}

/** Despierta a los miembros con entradas sin ver en la bandeja. Devuelve cuántos despertares se hicieron. */
export async function despertarPorBandeja(deps: DepsDeGerente, repo: RepositorioMundo, bandeja: BandejaDeEventos, huella: Huella, mundoId: string, ahoraMs: number): Promise<number> {
  const uid = uidDeMundo(mundoId);
  if (!uid) return 0;
  let hechos = 0;
  try {
    const miembros = await bandeja.miembrosConEntradasSinVer(mundoId, MAX_DESPERTARES_DE_BANDEJA_POR_PASADA);
    if (miembros.length === 0) return 0;
    const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
    if (!guardado) return 0;
    const piso = ahoraMs - MAX_ESPERA_DE_DESPERTAR_DE_BANDEJA_MS;
    for (const personaId of miembros) {
      // Se vuelve a leer el mundo por cada miembro: el anterior pudo haber actuado sobre lo mismo.
      const nucleo: Nucleo = migrar(((await repo.transaccion(mundoId, async (tx) => tx.leerNucleo())) ?? guardado).guardado);
      const persona = nucleo.mundo.personas[personaId];
      const entradas = await bandeja.entradasSinVer(mundoId, personaId, piso, MAX_ENTRADAS_POR_DESPERTAR_DE_BANDEJA);
      if (entradas.length === 0 || !persona?.empresaId) {
        // Nada que contar (todo era viejo) o la persona ya no está (o no es de ninguna empresa): se da por visto para no volver a mirarlo.
        await bandeja.marcarVistas(mundoId, personaId, Math.max(piso, ...entradas.map((e) => e.enrutadaEnMs))).catch(() => undefined);
        continue;
      }
      const hasta = Math.max(...entradas.map((e) => e.enrutadaEnMs));
      const dia = deps.reloj.ahora().toISOString().slice(0, 10);
      let porMiembro = false;
      let global = false;
      try {
        if (deps.cuota) {
          const topeDelMiembro = deps.cuotaDiariaIAPorMiembro ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIAPorMiembro;
          if (!(await deps.cuota.reservarDeMiembro(uid, dia, personaId, topeDelMiembro))) {
            await bandeja.anotarMotivoSinDespertar(mundoId, personaId, `No se lo despierta: ya gastó su cupo diario de ${topeDelMiembro} llamadas a la IA`, ahoraMs).catch(() => undefined);
            continue;
          }
          porMiembro = true;
          if (!(await deps.cuota.reservar(uid, dia, deps.cuotaDiariaIA ?? CONFIGURACION_POR_DEFECTO.cuotaDiariaIA))) {
            await deps.cuota.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
            await bandeja.anotarMotivoSinDespertar(mundoId, personaId, 'No se lo despierta: se agotó el cupo diario de llamadas a la IA del jugador', ahoraMs).catch(() => undefined);
            continue;
          }
          global = true;
        }
        const clave = `bandeja-${personaId}-${hasta}`.slice(0, 64);
        // Siempre la situación completa de la empresa y todas sus funciones: lo que llegó a la bandeja es solo el motivo del despertar.
        const acciones = situacionDeLaEmpresa(nucleo, persona.empresaId, ahoraMs, await entrevistasDe(nucleo, persona.empresaId, deps.entrevistaDe, mundoId), [], personaId);
        const salida = await deps.despertador.despertar({
          identidad: { clienteId: CLIENTE, mundoId },
          personaId,
          duenoId: persona.empresaId,
          idempotencia: clave,
          ahoraMs,
          motivo: { tipo: 'bandeja', origen: 'sistema' },
          novedades: [{ origen: 'sistema' as const, texto: recordatorioDePromesas(ahoraMs) }, ...entradas.map((e) => ({ origen: 'sistema' as const, texto: textoDeEntrada(e) })), ...(acciones.texto ? [{ origen: 'sistema' as const, texto: acciones.texto }] : []), ...acciones.datos.map((texto) => ({ origen: 'sistema' as const, texto: texto.slice(0, 1900) }))],
          rol: persona.puesto ?? 'miembro del equipo',
          catalogo: acciones.catalogo,
          instruccionesDelJuego: INSTRUCCIONES_DE_BANDEJA,
        });
        const miembrosDeLaEmpresa = Object.values(nucleo.mundo.personas).filter((q) => q.empresaId === persona.empresaId && !q.candidatura);
        const paraCompanero = !salida.accion && esMensajeParaCompanero(salida, miembrosDeLaEmpresa, personaId);
        const dijo = paraCompanero ? undefined : (salida.preguntaAlDueno?.pregunta ?? salida.mensaje?.texto);
        const criterios: Criterios = (await deps.criteriosDe?.(mundoId, personaId, ahoraMs).catch(() => undefined)) ?? {};
        const actuar = acciones.aplicar(salida, personaId, ahoraMs, criterios);
        const pideEnMs = salida.pideDespertarEnMs;
        if (dijo || actuar || paraCompanero || pideEnMs !== undefined) {
          const esPregunta = salida.preguntaAlDueno !== undefined;
          await ejecutarEnUnidad(repo, huella, {
            mundoId,
            idempotencia: clave,
            ahoraMs,
            operacion: (n) => {
              const hecha: ResultadoDeDecision | undefined = actuar?.(n);
              const base = hecha?.aplicada ? hecha.nucleo : n;
              const r = dijo ? aplicarMensajeDeMiembro(base, personaId, { texto: dijo, esPregunta }, ahoraMs) : undefined;
              const salidas = [...(hecha?.aplicada ? hecha.salidas : []), ...(r?.salidas ?? [])];
              const conReloj = r?.nucleo ?? base;
              // Si prometió algo, el calendario decide si acepta su despertador (a futuro, con lugar y separado de los otros); lo que dijo queda de nota.
              const nucleoFinal = pideEnMs !== undefined ? agendarDespertadorPropio(conReloj, personaId, persona.empresaId!, pideEnMs, ahoraMs, ahoraMs, dijo ?? '').nucleo : conReloj;
              const anexos = salidas.flatMap((s, i) => {
                const a = anexoDeNovedad(s, ahoraMs, i, nucleoFinal);
                return a ? [a] : [];
              });
              // Lo que el miembro hizo sobre el mundo es un hecho y queda en el registro. Lo que dice por lo que le llegó a su bandeja a propósito no se registra: no vuelve a la bandeja de nadie (evita cascadas de despertares).
              const eventos = anexosDeEventos(hecha?.aplicada ? hecha.salidas : [], ahoraMs, nucleoFinal);
              const chat = mensajesAlChat(nucleoFinal, personaId, clave, ahoraMs, r?.salidas ?? []);
              return { nucleo: nucleoFinal, respuesta: { aplicada: !!(hecha?.aplicada || r?.aplicada) }, anexos: [...anexos, ...eventos, ...chat.anexos], salida: chat.avisos, ...(eventos.length ? { eventosNuevos: true } : {}) };
            },
          });
        }
        await bandeja.marcarVistas(mundoId, personaId, hasta);
        await bandeja.anotarMotivoSinDespertar(mundoId, personaId, null, ahoraMs).catch(() => undefined);
        hechos++;
      } catch (e) {
        await bandeja.anotarMotivoSinDespertar(mundoId, personaId, `Falló el despertar: ${e instanceof Error ? e.message : String(e)}`, ahoraMs).catch(() => undefined);
        if (global) await deps.cuota?.devolver(uid, dia).catch(() => undefined);
        if (porMiembro) await deps.cuota?.devolverDeMiembro(uid, dia, personaId).catch(() => undefined);
        // Una falla no frena a los demás: las entradas siguen sin ver y se vuelve a intentar.
      }
    }
  } catch {
    // Una falla acá no frena el avance de los mundos.
  }
  return hechos;
}
