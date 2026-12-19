/**
 * Las novedades del equipo que se ven en Hoy (el "parte"): lo que los miembros resolvieron, lo que consultan y
 * sus partes periódicos. Se guardan como documentos de `empresas/{e}/partes` con el texto ya armado (plantilla,
 * sin IA: más adelante la IA puede redactarlas en la voz de cada miembro). Las ve solo el dueño.
 */
import { type Json, type Nucleo, type Prioridad, prioridadDe } from '@light-delay/motor';
import type { Anexo } from '../puertos/repositorioMundo.js';

/** Los tipos de salida del motor que se guardan como novedad del equipo. */
export const TIPOS_DE_NOVEDAD: ReadonlySet<string> = new Set(['resolvio-un-miembro', 'consulta-de-miembro', 'parte-de-miembro']);

const creditos = (n: number): string => `${Math.round(n).toLocaleString('es-AR')} créditos`;

/** El texto de una novedad, en la voz de un resumen (primera persona del miembro). `null` si no hay qué decir. */
export function textoDeNovedad(tipo: string, datos: Record<string, Json>, nucleo: Nucleo): string | null {
  const pedido = typeof datos['pedidoId'] === 'string' ? nucleo.mundo.pedidos?.[datos['pedidoId']] : undefined;
  const nave = typeof datos['activoId'] === 'string' ? nucleo.mundo.activos[datos['activoId']] : undefined;
  const ruta = pedido ? `${pedido.carga} de ${pedido.cliente}` : 'un pedido';
  const nombreDeNave = nave ? `la nave ${nave.matricula}` : 'una nave';
  if (tipo === 'resolvio-un-miembro') {
    if (datos['que'] === 'acepto-pedido') return `Acepté ${ruta}${pedido ? ` (${creditos(pedido.pago)})` : ''} y salió ${nombreDeNave}.`;
    if (datos['que'] === 'mando-de-vuelta-la-nave') return `Mandé de vuelta ${nombreDeNave}: no apareció carga para traer.`;
    return null;
  }
  if (tipo === 'consulta-de-miembro') {
    if (typeof datos['texto'] === 'string' && datos['texto'].trim()) return datos['texto'];
    if (datos['motivo'] === 'nave') return `Tengo ${nombreDeNave} esperando en la Luna. ¿Espero una carga de vuelta o la mando vacía?`;
    return `Entró ${ruta}${pedido ? ` por ${creditos(pedido.pago)}` : ''} y no quiero aceptarlo sin consultarte. ¿Lo tomo?`;
  }
  if (tipo === 'parte-de-miembro') return typeof datos['texto'] === 'string' && datos['texto'].trim() ? datos['texto'] : null; // el parte lo escribe el miembro
  return null;
}

/** El documento de una novedad del equipo: va a `empresas/{e}/partes/{enMs-orden}`. `null` si no es de este tipo o no hay empresa. */
export function anexoDeNovedad(salida: { readonly tipo: string; readonly datos?: unknown }, enMs: number, orden: number, nucleo: Nucleo): Anexo | null {
  if (!TIPOS_DE_NOVEDAD.has(salida.tipo)) return null;
  const d = (salida.datos ?? {}) as Record<string, Json>;
  const empresaId = typeof d['empresaId'] === 'string' ? d['empresaId'] : null;
  if (!empresaId) return null;
  const texto = textoDeNovedad(salida.tipo, d, nucleo);
  if (!texto) return null;
  const prioridad: Prioridad = prioridadDe(salida.tipo, d);
  const cuando = typeof d['hastaMs'] === 'number' ? d['hastaMs'] : enMs; // un parte lleva la hora en que se escribió, aunque se procese después
  const quien = typeof d['nombre'] === 'string' ? d['nombre'] : null;
  return {
    ruta: `empresas/${empresaId}/partes/${cuando}-${String(orden).padStart(3, '0')}`,
    datos: { tipo: salida.tipo, prioridad, personaId: typeof d['personaId'] === 'string' ? d['personaId'] : null, nombre: quien, texto, enMs: cuando },
  };
}
