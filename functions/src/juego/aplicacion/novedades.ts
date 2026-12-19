/**
 * Las novedades del equipo que se ven en Hoy (el "parte"): lo que los miembros resolvieron, lo que consultan y
 * sus partes periódicos. Se guardan como documentos de `empresas/{e}/partes` con el texto ya armado (plantilla,
 * sin IA: más adelante la IA puede redactarlas en la voz de cada miembro). Las ve solo el dueño.
 */
import { type Json, type Nucleo, type Prioridad, prioridadDe } from '@light-delay/motor';
import type { Anexo } from '../puertos/repositorioMundo.js';

/** Los tipos de salida del motor que se guardan como novedad del equipo. */
export const TIPOS_DE_NOVEDAD: ReadonlySet<string> = new Set(['resolvio-un-miembro', 'consulta-de-miembro', 'parte-de-miembro']);

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const creditos = (n: number): string => `${Math.round(n).toLocaleString('es-AR')} créditos`;
const unaONadie = (n: number, uno: string, varios: string): string => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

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
  if (tipo === 'parte-de-miembro') {
    const entregados = num(datos['entregados']);
    if (datos['largo'] === 'breve') return entregados > 0 ? `${unaONadie(entregados, 'entrega', 'entregas')}, ${creditos(num(datos['cobrado']))} cobrados.` : 'Sin entregas.';
    const partes: string[] = [];
    partes.push(entregados > 0 ? `Entregamos ${unaONadie(entregados, 'pedido', 'pedidos')} y se cobraron ${creditos(num(datos['cobrado']))}.` : 'No hubo entregas.');
    const enCurso = num(datos['enCurso']);
    const abiertos = num(datos['abiertos']);
    const esperando = num(datos['esperandoEnLaLuna']);
    const pendientes = [
      enCurso > 0 ? `${unaONadie(enCurso, 'pedido en viaje', 'pedidos en viaje')}` : '',
      abiertos > 0 ? `${unaONadie(abiertos, 'pedido por decidir', 'pedidos por decidir')}` : '',
      esperando > 0 ? `${unaONadie(esperando, 'nave esperando en la Luna', 'naves esperando en la Luna')}` : '',
    ].filter(Boolean);
    partes.push(pendientes.length ? `Quedan ${pendientes.join(', ')}.` : 'No queda nada pendiente.');
    const detalle = Array.isArray(datos['detalleEnCurso']) ? (datos['detalleEnCurso'] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    if (datos['largo'] === 'completo' && detalle.length > 0) partes.push(`En viaje: ${detalle.join('; ')}.`);
    return partes.join(' ');
  }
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
