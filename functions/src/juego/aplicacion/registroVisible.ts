/**
 * Lo que queda a la vista del dueño de todo lo que el motor avisa (las "salidas"): un solo patrón para todos los casos.
 * Los eventos de la bandeja (eventos.ts) son para que se enteren los miembros y duran poco; esto es para que lo vea el dueño
 * en la app, sin conocer ningún tipo de salida en particular. Se deduce de convenciones de los datos:
 *
 * - Conversaciones entre compañeros: toda salida con `personaId` (quien escribe), `paraPersonaId` (a quien) y `mensaje` queda
 *   como un canal de solo lectura entre los dos (`canales/conv-…`), con sus integrantes.
 * - Actividad de los miembros: las salidas en las que un miembro del equipo actúa (`HECHOS_DE_MIEMBRO`: en ellas `personaId` es
 *   quien hizo la cosa, no a quien le pasó) quedan como un hecho de esa persona (`actividad`), con lo que hizo (`que` o el tipo).
 * - Plata: toda salida `movimientos` suma ingresos y gastos (`actividad`), y deja un punto con la caja resultante.
 *
 * Los documentos tienen ids que salen de la hora y el orden: aplicar dos veces la misma operación los pisa, no los duplica.
 */
import { EMPRESA_DEL_JUGADOR, type Nucleo, llegadaEntre } from '@light-delay/motor';
import type { Anexo } from '../puertos/repositorioMundo.js';

type Datos = Readonly<Record<string, unknown>>;
type Salida = { readonly tipo: string; readonly datos?: unknown };

const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const numero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const datosDe = (s: Salida): Datos => (typeof s.datos === 'object' && s.datos !== null && !Array.isArray(s.datos) ? (s.datos as Datos) : {});

/** Las salidas en las que `personaId` es quien actuó. En otras (una contratación, un despido) `personaId` es el afectado. */
export const HECHOS_DE_MIEMBRO: ReadonlySet<string> = new Set(['resolvio-un-miembro', 'mensaje-de-companero', 'parte-de-miembro', 'consulta-de-miembro']);

/** El id del canal de la conversación entre dos personas: el mismo en las dos direcciones. */
export const canalDeConversacion = (aId: string, bId: string): string => `conv-${[aId, bId].sort().join('-')}`.slice(0, 120);

const dato = (n: Nucleo, id: string) => {
  const p = n.mundo.personas[id];
  return p && !p.candidatura ? { nombre: p.nombre, puesto: p.puesto ?? '' } : undefined;
};

/** Las conversaciones entre dos personas del equipo que dejan estas salidas (un canal y un mensaje por salida). */
export function anexosDeConversaciones(salidas: readonly Salida[], enMs: number, nucleo: Nucleo): readonly Anexo[] {
  const anexos: Anexo[] = [];
  salidas.forEach((s, i) => {
    const d = datosDe(s);
    const deId = texto(d['personaId']);
    const aId = texto(d['paraPersonaId']);
    const mensaje = texto(d['mensaje']);
    if (!deId || !aId || !mensaje || d['empresaId'] !== EMPRESA_DEL_JUGADOR) return;
    const de = dato(nucleo, deId);
    const a = dato(nucleo, aId);
    if (!de || !a) return;
    const rxMs = llegadaEntre(nucleo, deId, aId, enMs);
    const base = `empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalDeConversacion(deId, aId)}`;
    anexos.push({ ruta: base, datos: { titulo: `${de.nombre} ↔ ${a.nombre}`, subtitulo: 'Equipo · charla entre compañeros', tipo: 'conversacion', miembros: [de, a] } });
    anexos.push({
      ruta: `${base}/mensajes/m-${enMs}-${String(i).padStart(3, '0')}`,
      datos: { de: 'persona', deNombre: de.nombre, texto: mensaje.slice(0, 600), txMs: enMs, rxMs, ackMs: rxMs, demoraMs: rxMs - enMs, visibleDesde: enMs },
      marcasDeTiempo: ['visibleDesde'],
    });
  });
  return anexos;
}

/** Los hechos de cada miembro y el movimiento de la plata que dejan estas salidas. */
export function anexosDeActividad(salidas: readonly Salida[], enMs: number, nucleo: Nucleo): readonly Anexo[] {
  const anexos: Anexo[] = [];
  let hubo = false;
  salidas.forEach((s, i) => {
    const d = datosDe(s);
    if (d['empresaId'] !== EMPRESA_DEL_JUGADOR) return;
    const ruta = (cola: string) => `empresas/${EMPRESA_DEL_JUGADOR}/actividad/${enMs}-${String(i).padStart(3, '0')}-${cola}`.slice(0, 200);
    if (s.tipo === 'movimientos' && Array.isArray(d['movimientos'])) {
      const mov = (d['movimientos'] as readonly Datos[]).map((m) => numero(m['monto']));
      const ingresos = mov.filter((m) => m > 0).reduce((t, m) => t + m, 0);
      const gastos = mov.filter((m) => m < 0).reduce((t, m) => t - m, 0);
      if (ingresos > 0 || gastos > 0) {
        hubo = true;
        anexos.push({ ruta: ruta('flujo'), datos: { tipo: 'flujo', enMs: numero(d['enMs']) || enMs, ingresos: Math.round(ingresos), gastos: Math.round(gastos) } });
      }
      return;
    }
    if (!HECHOS_DE_MIEMBRO.has(s.tipo)) return;
    const personaId = texto(d['personaId']);
    const quien = personaId ? dato(nucleo, personaId) : undefined;
    if (!personaId || !quien || nucleo.mundo.personas[personaId]?.empresaId !== EMPRESA_DEL_JUGADOR) return;
    hubo = true;
    anexos.push({ ruta: ruta('hecho'), datos: { tipo: 'hecho', enMs, personaId, nombre: quien.nombre, puesto: quien.puesto, que: texto(d['que']) ?? s.tipo } });
  });
  const caja = nucleo.mundo.empresas[EMPRESA_DEL_JUGADOR]?.finanzas.caja;
  if (hubo && typeof caja === 'number') anexos.push({ ruta: `empresas/${EMPRESA_DEL_JUGADOR}/actividad/${enMs}-caja`, datos: { tipo: 'caja', enMs, caja: Math.round(caja) } });
  return anexos;
}

/** Todo lo que estas salidas dejan a la vista del dueño. */
export const anexosVisibles = (salidas: readonly Salida[], enMs: number, nucleo: Nucleo): readonly Anexo[] => [...anexosDeConversaciones(salidas, enMs, nucleo), ...anexosDeActividad(salidas, enMs, nucleo)];

