/**
 * Registro de eventos de la bandeja (docs/arquitectura-miembros-y-modelos.md, sección 23, etapa 2, propuesta).
 * Todo lo que el motor le avisa al resto del sistema (las "salidas") queda registrado como un evento del mundo, con
 * tipo, entidad, estado y un texto corto en castellano, y se guarda 7 días. Es solo el registro: todavía nadie lo lee.
 *
 * Cablear cero: nada acá conoce un tipo de salida en particular. Todo se deduce de convenciones de los datos:
 * - el tipo del evento es el tipo de la salida;
 * - la empresa es `datos.empresaId` (sin empresa, no hay a quién avisar y no se registra);
 * - la entidad es el primer campo `xxxId` (que no sea la empresa ni la persona que actúa): `pedidoId` es un pedido;
 * - el estado es `datos.estado` o, si no, `datos.que`;
 * - el texto es `datos.texto` si la salida lo trae. Si no, se arma con el tipo y el nombre de la entidad, buscado por
 *   id en lo que tenga el mundo. Una salida nueva que quiera un texto mejor lo trae en `datos.texto`.
 */
import { Evento, MAX_EVENTOS_REGISTRADOS_POR_PASADA, MAX_LARGO_DE_EVENTO } from '@light-delay/contrato';
import { type EventoAgendado, type Json, type Nucleo, duenoDelEvento } from '@light-delay/motor';
import type { Anexo } from '../puertos/repositorioMundo.js';
import { anexosVisibles } from './registroVisible.js';

type Datos = Readonly<Record<string, unknown>>;

/** Los campos que nombran a un actor y no a la cosa de la que trata el evento. */
const NO_ES_ENTIDAD: ReadonlySet<string> = new Set(['empresaId', 'personaId']);
/** De dónde sacar un nombre legible de una cosa del mundo, en este orden. */
const CAMPOS_DE_NOMBRE = ['nombre', 'matricula', 'titulo', 'carga'] as const;

const kebab = (s: string): string => s.replace(/([A-Z])/g, (c) => `-${c.toLowerCase()}`);
const esTexto = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** La entidad de la que trata el evento, según los campos `xxxId`. Si no hay otra, la persona. */
function entidadDe(d: Datos): { tipo: string; id: string } | undefined {
  const candidatos = Object.entries(d).flatMap(([clave, v]) => {
    const m = /^(.+)Id$/.exec(clave);
    return m && esTexto(v) ? [{ clave, tipo: kebab(m[1]!), id: v }] : [];
  });
  const cosa = candidatos.find((c) => !NO_ES_ENTIDAD.has(c.clave)) ?? candidatos.find((c) => c.clave === 'personaId');
  return cosa ? { tipo: cosa.tipo, id: cosa.id } : undefined;
}

/** Un nombre legible para el id, buscado en las colecciones del mundo (personas, naves, pedidos…). Sin nombre, `undefined`. */
function nombreDe(nucleo: Nucleo, id: string): string | undefined {
  for (const coleccion of Object.values(nucleo.mundo)) {
    if (typeof coleccion !== 'object' || coleccion === null || Array.isArray(coleccion)) continue;
    const cosa = (coleccion as Record<string, unknown>)[id];
    if (typeof cosa !== 'object' || cosa === null) continue;
    for (const campo of CAMPOS_DE_NOMBRE) {
      const v = (cosa as Record<string, unknown>)[campo];
      if (esTexto(v)) return v;
    }
  }
  return undefined;
}

export const legible = (tipo: string): string => {
  const t = tipo.replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Los eventos que dejan estas salidas, en orden. Las que no se pueden describir (sin empresa, o que no pasan el contrato) se saltean. */
export function eventosDeSalidas(salidas: readonly { readonly tipo: string; readonly datos?: unknown }[], enMs: number, nucleo: Nucleo, marca = ''): readonly Evento[] {
  const eventos: Evento[] = [];
  salidas.forEach((s, i) => {
    const d = (typeof s.datos === 'object' && s.datos !== null && !Array.isArray(s.datos) ? s.datos : {}) as Datos;
    if (!esTexto(d['empresaId'])) return;
    const entidad = entidadDe(d);
    const estado = esTexto(d['estado']) ? d['estado'] : esTexto(d['que']) ? d['que'] : undefined;
    const nombre = entidad ? nombreDe(nucleo, entidad.id) : undefined;
    const texto = (esTexto(d['texto']) ? d['texto'] : `${legible(s.tipo)}${nombre ? `: ${nombre}` : ''}`).slice(0, MAX_LARGO_DE_EVENTO);
    const r = Evento.safeParse({
      id: `${enMs}-${marca}${String(i).padStart(3, '0')}-${s.tipo}`.slice(0, 64),
      empresaId: d['empresaId'],
      enMs,
      tipo: s.tipo,
      ...(entidad ? { entidad } : {}),
      ...(estado ? { estado } : {}),
      ...(esTexto(d['paraPersonaId']) ? { paraPersonaId: d['paraPersonaId'] } : {}),
      texto,
    });
    if (r.success) eventos.push(r.data);
  });
  return eventos.slice(0, MAX_EVENTOS_REGISTRADOS_POR_PASADA);
}

/**
 * El reloj del mundo también es un hecho: que llegue una nave, que venza un pedido o que toque pagar sueldos le puede
 * importar a alguien. Cada evento de la agenda que se procesó queda registrado a la hora en que estaba agendado, con la
 * empresa dueña (la del evento o la de su activo) y lo que traiga en sus datos; el mismo registro de todo lo demás. Los
 * que no son de una empresa (los despertadores de un miembro y los del entorno) no se registran.
 */
export function eventosDeReloj(procesados: readonly EventoAgendado[], nucleo: Nucleo): readonly Evento[] {
  const eventos: Evento[] = [];
  procesados.forEach((e, i) => {
    const dueno = duenoDelEvento(nucleo, e);
    const empresaId = dueno.tipo === 'empresa' ? dueno.id : dueno.tipo === 'activo' ? nucleo.mundo.activos[dueno.id]?.empresaId : undefined;
    if (!empresaId) return;
    const datos = typeof e.datos === 'object' && e.datos !== null && !Array.isArray(e.datos) ? (e.datos as Datos) : {};
    eventos.push(...eventosDeSalidas([{ tipo: e.tipo, datos: { ...datos, empresaId } }], e.en, nucleo, `r${String(i).padStart(2, '0')}-`));
  });
  return eventos.slice(0, MAX_EVENTOS_REGISTRADOS_POR_PASADA);
}

/** El documento de un evento: va a `mundos/{m}/eventos/{id}`, con la marca `ruteado: false` hasta que lo mire el router. Solo lo escribe el servidor y la app no lo lee. */
export function anexoDeEvento(e: Evento): Anexo {
  return { ruta: `eventos/${e.id}`, datos: { ...(e as unknown as { readonly [k: string]: Json }), ruteado: false } };
}

/** Los anexos de todos los eventos de estas salidas, listos para sumar a los de la operación, y lo que dejan a la vista del dueño (registroVisible.ts): todo hecho pasa por acá. */
export const anexosDeEventos = (salidas: readonly { readonly tipo: string; readonly datos?: unknown }[], enMs: number, nucleo: Nucleo): readonly Anexo[] => [
  ...eventosDeSalidas(salidas, enMs, nucleo).map(anexoDeEvento),
  ...anexosVisibles(salidas, enMs, nucleo),
];
