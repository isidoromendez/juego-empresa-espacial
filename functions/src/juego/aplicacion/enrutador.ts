/**
 * El router de la bandeja de eventos (docs/arquitectura-miembros-y-modelos.md, sección 23, etapa 4, propuesta).
 * Por cada evento nuevo decide a qué miembros les importa, mirando solo los intereses que ellos mismos anotaron:
 *  1. filtros exactos (tipo, entidad, estado): sin costo y sin falsos negativos;
 *  2. el resto de los intereses (texto libre) pasa por el clasificador, una llamada por evento y por tandas de hasta
 *     `MAX_INTERESES_POR_CLASIFICACION`, y entra lo que pasa el umbral;
 *  3. la respuesta se guarda por tipo de evento y versión del conjunto de intereses de los miembros: cualquier alta, baja,
 *     cambio o vencimiento cambia la versión y la invalida sola. Además vence a las 6 horas, como red.
 * Cablear cero: no hay temas, puestos ni tipos de evento en el código; todo sale de los eventos y de los intereses.
 * Cada decisión queda registrada (a quién, con qué puntajes, si salió del caché) para revisar por qué alguien se enteró o no.
 */
import {
  type DecisionDeBandeja,
  type EntradaDeBandeja,
  type Evento,
  GUARDAR_CACHE_DE_CLASIFICACION_MS,
  type Interes,
  MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA,
  MAX_ESPERA_DE_ENRUTAMIENTO_MS,
  MAX_EVENTOS_A_CLASIFICAR_POR_PASADA,
  MAX_INTERESES_EN_UNA_ENTRADA,
  MAX_INTERESES_POR_CLASIFICACION,
  MAX_PUNTAJES_EN_EL_REGISTRO,
  UMBRAL_DE_CLASIFICACION,
  type ViaDeEntrega,
  cumpleFiltro,
} from '@light-delay/contrato';
import { type Persona, migrar } from '@light-delay/motor';
import type { BandejaDeEventos, CacheDeClasificacion, ResultadoDeEnrutar } from '../puertos/bandejaDeEventos.js';
import type { ClasificadorDeEventos } from '../puertos/clasificadorDeEventos.js';
import type { Huella } from '../puertos/huella.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';

export interface DepsDeEnrutador {
  readonly clasificador: ClasificadorDeEventos;
  readonly cache: CacheDeClasificacion;
  readonly huella: Huella;
}

interface Libre {
  readonly clave: string;
  readonly persona: Persona;
  readonly interes: Interes;
}

interface Entrega {
  via: ViaDeEntrega;
  puntaje?: number;
  motivo: string;
  readonly interesIds: string[];
}

const claveDe = (personaId: string, interesId: string): string => `${personaId}|${interesId}`;

/** Decide a quién le toca cada evento. No escribe nada: devuelve lo que hay que guardar. */
export async function enrutarEventos(deps: DepsDeEnrutador, mundoId: string, personas: readonly Persona[], eventos: readonly Evento[], ahoraMs: number): Promise<ResultadoDeEnrutar> {
  const entradas: EntradaDeBandeja[] = [];
  const decisiones: DecisionDeBandeja[] = [];
  const enrutados: string[] = [];
  const recibidas = new Map<string, number>();

  for (const evento of eventos.slice(0, MAX_EVENTOS_A_CLASIFICAR_POR_PASADA)) {
    const miembros = personas.filter((p) => p.empresaId === evento.empresaId && !p.candidatura && (p.intereses?.length ?? 0) > 0).sort((a, b) => a.id.localeCompare(b.id));
    const entregas = new Map<string, Entrega>();
    const entregar = (p: Persona, i: Interes, via: ViaDeEntrega, puntaje?: number): void => {
      const previa = entregas.get(p.id);
      if (!previa) entregas.set(p.id, { via, ...(puntaje !== undefined ? { puntaje } : {}), motivo: i.texto, interesIds: [i.id] });
      else if (previa.interesIds.length < MAX_INTERESES_EN_UNA_ENTRADA && !previa.interesIds.includes(i.id)) previa.interesIds.push(i.id);
    };

    // 0) Un mensaje de un compañero va directo a su destinatario: no se clasifica.
    if (evento.paraPersonaId) {
      const destino = personas.find((p) => p.id === evento.paraPersonaId && p.empresaId === evento.empresaId && !p.candidatura);
      if (destino && (recibidas.get(destino.id) ?? 0) < MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA) {
        recibidas.set(destino.id, (recibidas.get(destino.id) ?? 0) + 1);
        entradas.push({ eventoId: evento.id, personaId: destino.id, empresaId: evento.empresaId, enMs: evento.enMs, enrutadaEnMs: ahoraMs, tipo: evento.tipo, ...(evento.entidad ? { entidad: evento.entidad } : {}), texto: evento.texto, interesIds: ['i-directo'], motivo: 'Un compañero de tu equipo te escribió', via: 'filtro' });
        decisiones.push({ eventoId: evento.id, empresaId: evento.empresaId, tipo: evento.tipo, enMs: evento.enMs, enrutadaEnMs: ahoraMs, clasificado: false, deCache: false, puntajes: {}, entregados: [{ personaId: destino.id, via: 'filtro' }], descartadas: 0 });
      } else {
        decisiones.push({ eventoId: evento.id, empresaId: evento.empresaId, tipo: evento.tipo, enMs: evento.enMs, enrutadaEnMs: ahoraMs, clasificado: false, deCache: false, puntajes: {}, entregados: [], descartadas: destino ? 1 : 0 });
      }
      enrutados.push(evento.id);
      continue;
    }

    // 1) Filtros exactos. Un interés con filtro se resuelve solo así; uno sin filtro va al clasificador.
    const libres: Libre[] = [];
    for (const p of miembros) {
      for (const i of p.intereses ?? []) {
        if (i.filtro) {
          if (cumpleFiltro(evento, i.filtro)) entregar(p, i, 'filtro');
        } else libres.push({ clave: claveDe(p.id, i.id), persona: p, interes: i });
      }
    }

    // 2) Clasificador, con el caché por tipo de evento y versión del conjunto de intereses.
    let clasificado = false;
    let deCache = false;
    let error: string | undefined;
    const puntajes: Record<string, number> = {};
    if (libres.length > 0) {
      const version = deps.huella(JSON.stringify(miembros.map((p) => [p.id, p.versionDeIntereses ?? ''])));
      const guardado = await deps.cache.leer(mundoId, evento.tipo).catch(() => undefined);
      if (guardado && guardado.version === version && guardado.enMs <= ahoraMs && ahoraMs - guardado.enMs < GUARDAR_CACHE_DE_CLASIFICACION_MS) {
        deCache = true;
        for (const l of libres) if (guardado.calzan.includes(l.clave)) entregar(l.persona, l.interes, 'cache');
      } else {
        try {
          const calzan: string[] = [];
          const nuevas: { l: Libre; puntaje: number }[] = [];
          for (let desde = 0; desde < libres.length; desde += MAX_INTERESES_POR_CLASIFICACION) {
            const lote = libres.slice(desde, desde + MAX_INTERESES_POR_CLASIFICACION);
            // Al clasificador se le pasan ids propios del lote: los de los miembros solo son únicos dentro de cada uno.
            const respuesta = await deps.clasificador.clasificar({ evento, intereses: lote.map((l, k) => ({ ...l.interes, id: `c${k}` })) });
            lote.forEach((l, k) => nuevas.push({ l, puntaje: respuesta.puntajes[`c${k}`] ?? 0 }));
          }
          for (const { l, puntaje } of nuevas) {
            if (Object.keys(puntajes).length < MAX_PUNTAJES_EN_EL_REGISTRO) puntajes[l.clave] = puntaje;
            if (puntaje >= UMBRAL_DE_CLASIFICACION) {
              calzan.push(l.clave);
              entregar(l.persona, l.interes, 'clasificador', puntaje);
            }
          }
          clasificado = true;
          await deps.cache.guardar(mundoId, evento.tipo, { version, enMs: ahoraMs, calzan }).catch(() => undefined);
        } catch (e) {
          error = (e instanceof Error ? e.message : 'falló el clasificador').slice(0, 200);
        }
      }
    }

    // Si el clasificador falló y el evento todavía es joven, se reintenta en la próxima pasada sin entregar nada a medias.
    if (error && ahoraMs - evento.enMs < MAX_ESPERA_DE_ENRUTAMIENTO_MS) continue;

    // 3) Entradas en las bandejas, con el tope por miembro y por pasada.
    let descartadas = 0;
    const entregados: DecisionDeBandeja['entregados'] = [];
    for (const [personaId, e] of [...entregas.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const n = recibidas.get(personaId) ?? 0;
      if (n >= MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA) {
        descartadas++;
        continue;
      }
      recibidas.set(personaId, n + 1);
      entradas.push({
        eventoId: evento.id,
        personaId,
        empresaId: evento.empresaId,
        enMs: evento.enMs,
        enrutadaEnMs: ahoraMs,
        tipo: evento.tipo,
        ...(evento.entidad ? { entidad: evento.entidad } : {}),
        ...(evento.estado ? { estado: evento.estado } : {}),
        texto: evento.texto,
        interesIds: e.interesIds,
        motivo: e.motivo,
        via: e.via,
        ...(e.puntaje !== undefined ? { puntaje: e.puntaje } : {}),
      });
      entregados.push({ personaId, via: e.via });
    }
    decisiones.push({ eventoId: evento.id, empresaId: evento.empresaId, tipo: evento.tipo, enMs: evento.enMs, enrutadaEnMs: ahoraMs, clasificado, deCache, ...(error ? { error } : {}), puntajes, entregados, descartadas });
    enrutados.push(evento.id);
  }
  return { entradas, decisiones, enrutados };
}

/**
 * Una pasada del router sobre un mundo: toma los eventos sin enrutar, lee a las personas con sus intereses (el proveedor los trae
 * al leer el núcleo) y guarda lo decidido. Devuelve cuántas entradas puso en las bandejas. Una falla no frena al resto del segundo plano.
 */
export async function enrutarMundo(deps: DepsDeEnrutador & { readonly bandeja: BandejaDeEventos }, repo: RepositorioMundo, mundoId: string, ahoraMs: number): Promise<number> {
  const eventos = await deps.bandeja.eventosSinEnrutar(mundoId, MAX_EVENTOS_A_CLASIFICAR_POR_PASADA);
  if (eventos.length === 0) return 0;
  const guardado = await repo.transaccion(mundoId, async (tx) => tx.leerNucleo());
  if (!guardado) return 0;
  const personas = Object.values(migrar(guardado.guardado).mundo.personas);
  const r = await enrutarEventos(deps, mundoId, personas, eventos, ahoraMs);
  if (r.enrutados.length > 0) await deps.bandeja.entregar(mundoId, r);
  return r.entradas.length;
}
