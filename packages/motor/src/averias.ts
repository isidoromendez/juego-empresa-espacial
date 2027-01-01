/**
 * Lo que les pasa a las naves y lo que los miembros pueden hacer (docs/ideas.md, 19). El motor no decide nada: cada vuelo pone a
 * prueba la nave (el proveedor de activos dice qué se rompe), lo que pasa se avisa una sola vez a quien va a bordo, y reparar o
 * llevar repuestos son órdenes de un miembro que el motor valida y cobra.
 */
import { type Averia, ORGANIZACION_TALLER, PRECIO_DEL_REPUESTO_POR_KG, type OperacionDeActivo, impuestoDe } from '@light-delay/contrato';
import type { Manejador, NuevoEvento, Salida } from './agenda.js';
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import { registrarMovimientos, tasaDelMundo } from './dinero.js';
import { efectoEnCaja, pagoConImpuesto } from './economia.js';
import type { Activo, DatosMundo, Nucleo } from './nucleo.js';
import { puedeActuarEn, type ResultadoDeDecision } from './operaciones.js';
import { sitioDeActivo } from './rutas.js';

export const USO_DE_NAVE = 'uso-de-nave';
/** Un rato después de un uso el mundo se vuelve a mirar, para avisar lo que haya pasado. */
export const REVISION_DE_NAVE = 'revision-de-nave';
const REVISAR_EN_MS = 60_000;
const MAXIMO_DE_INCIDENTES_AVISADOS = 100;

/** El uso de la nave en un vuelo cae entre el 25 % y el 75 % del viaje. */
export function eventoDeUso(azar: EstadoAzar, activoId: string, salidaMs: number, llegadaMs: number): { readonly evento: NuevoEvento; readonly azar: EstadoAzar } {
  const f = enteroEntre(azar, 25, 75);
  return { evento: { en: salidaMs + Math.round(((llegadaMs - salidaMs) * f.valor) / 100), tipo: USO_DE_NAVE, datos: { activoId } }, azar: f.azar };
}

export const manejadorUsoDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId } = evento.datos as { activoId: string };
  const nave = mundo.activos[activoId];
  if (!nave?.unidadId) return { mundo, azar };
  const op: OperacionDeActivo = { tipo: 'usar', id: `usar:${activoId}:${evento.en}`, unidadId: nave.unidadId, enMs: evento.en };
  return { mundo: encolarOperacionesDeActivos(mundo, [op]), azar, nuevos: [{ en: evento.en + REVISAR_EN_MS, tipo: REVISION_DE_NAVE, datos: { activoId } }] };
};

/** No hace nada por sí mismo: existe para que el mundo avance y `avisarIncidentes` mire la nave ya al día. */
export const manejadorRevisionDeNave: Manejador<DatosMundo> = ({ mundo, azar }) => ({ mundo, azar });

/** Lo que les pasó a las naves y todavía no se avisó. Le llega a quien va a bordo; sin nadie a bordo, a quien le interese la nave. */
export function avisarIncidentes(nucleo: Nucleo): { readonly nucleo: Nucleo; readonly salidas: readonly Salida[] } {
  const avisados = new Set(nucleo.mundo.incidentesAvisados ?? []);
  const nuevos: string[] = [];
  const salidas: Salida[] = [];
  for (const nave of Object.values(nucleo.mundo.activos)) {
    for (const i of nave.fisica?.incidentes ?? []) {
      if (avisados.has(i.id)) continue;
      nuevos.push(i.id);
      salidas.push({ tipo: 'incidente-de-nave', datos: { empresaId: nave.empresaId, activoId: nave.id, ...(nave.pilotoId ? { paraPersonaId: nave.pilotoId } : {}), texto: textoDelIncidente(nave, i.texto) } });
    }
  }
  if (!nuevos.length) return { nucleo, salidas };
  return { nucleo: { ...nucleo, mundo: { ...nucleo.mundo, incidentesAvisados: [...(nucleo.mundo.incidentesAvisados ?? []), ...nuevos].slice(-MAXIMO_DE_INCIDENTES_AVISADOS) } }, salidas };
}

const textoDelIncidente = (nave: Activo, que: string): string =>
  `La nave ${nave.matricula} (${nave.id}): ${que} Lleva ${nave.fisica?.repuestosKg ?? 0} kg de repuestos a bordo.`;

const pendientesDe = (m: DatosMundo, unidadId: string) => (m.operacionesDeActivosPendientes ?? []).filter((o) => 'unidadId' in o && o.unidadId === unidadId);

/** Cobra al taller y devuelve el mundo con la caja al día, o `null` si no alcanza. */
function pagarAlTaller(mundo: DatosMundo, empresaId: string, monto: number, idBase: string, enMs: number): DatosMundo | null {
  const empresa = mundo.empresas[empresaId];
  const tasa = tasaDelMundo(mundo);
  if (!empresa || empresa.finanzas.caja < monto + impuestoDe(monto, tasa)) return null;
  const movimientos = pagoConImpuesto('reparacion', monto, ORGANIZACION_TALLER, tasa);
  const pagado: DatosMundo = { ...mundo, empresas: { ...mundo.empresas, [empresaId]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja + efectoEnCaja(movimientos) } } } };
  return registrarMovimientos(pagado, { empresaId, idBase, enMs }, movimientos);
}

const hecho = (nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, que: string, mundo: DatosMundo): ResultadoDeDecision => ({
  nucleo: { ...nucleo, mundo },
  salidas: [{ tipo: 'resolvio-un-miembro', datos: { empresaId, personaId, que, activoId, prioridad: 'informativo' } }],
  aplicada: true,
});

/**
 * Reparar una falla. Con repuestos a bordo se arregla donde esté, si es de las que se pueden; si no, solo parada en puerto,
 * donde el taller pone los repuestos y cobra.
 */
export function repararAveriaDespierto(nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, averiaId: string, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId || !nave.unidadId) return no('Esa nave no es de la empresa.');
  const pendientes = pendientesDe(nucleo.mundo, nave.unidadId);
  const averias: readonly Averia[] = (nave.fisica?.averias ?? []).filter((a) => !pendientes.some((o) => o.tipo === 'reparar' && o.averiaId === a.id));
  const averia = averias.find((a) => a.id === averiaId) ?? (averias.length === 1 && averiaId === '' ? averias[0] : undefined);
  if (!averia) return no('Esa nave no tiene esa falla.');
  const gastados = pendientes.reduce((s, o) => (o.tipo === 'reparar' ? s + o.repuestosKg : s), 0);
  const aBordo = (nave.fisica?.repuestosKg ?? 0) - gastados;
  const conLoPropio = averia.reparableABordo && aBordo >= averia.repuestosKg;
  const enPuerto = sitioDeActivo(nave) !== null;
  if (!conLoPropio && !enPuerto) return no(averia.reparableABordo ? `Para repararla a bordo hacen falta ${averia.repuestosKg} kg de repuestos y hay ${Math.max(0, aBordo)} kg.` : 'Esa falla no se puede reparar a bordo: hay que hacerlo en puerto.');
  const costo = conLoPropio ? 0 : averia.repuestosKg * PRECIO_DEL_REPUESTO_POR_KG;
  const pagado = costo ? pagarAlTaller(nucleo.mundo, empresaId, costo, `reparacion:${averia.id}`, ahoraMs) : nucleo.mundo;
  if (!pagado) return no(`La caja no alcanza para pagarle al taller (${costo} créditos más impuesto).`);
  const op: OperacionDeActivo = { tipo: 'reparar', id: `reparar:${averia.id}`, unidadId: nave.unidadId, averiaId: averia.id, repuestosKg: conLoPropio ? averia.repuestosKg : 0, enMs: ahoraMs };
  return hecho(nucleo, empresaId, personaId, activoId, 'reparo', encolarOperacionesDeActivos(pagado, [op]));
}

/** Subir repuestos a una nave parada en puerto: se le compran al taller y viajan como masa. */
export function cargarRepuestosDespierto(nucleo: Nucleo, empresaId: string, personaId: string, activoId: string, kg: number, ahoraMs: number): ResultadoDeDecision {
  const no = (motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return no('Ese miembro no es de la empresa.');
  const nave = nucleo.mundo.activos[activoId];
  if (!nave || nave.empresaId !== empresaId || !nave.unidadId || !nave.fisica) return no('Esa nave no es de la empresa.');
  if (sitioDeActivo(nave) === null) return no('La nave está en viaje: los repuestos se suben en puerto.');
  const cantidad = Math.floor(kg);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return no('Hay que pedir una cantidad de repuestos mayor que cero.');
  const pendiente = pendientesDe(nucleo.mundo, nave.unidadId).reduce((s, o) => (o.tipo === 'cargar-repuestos' ? s + o.kg : s), 0);
  const lugar = nave.fisica.bodegaKg - (nave.fisica.repuestosKg ?? 0) - pendiente;
  if (cantidad > lugar) return no(`En la bodega entran ${Math.max(0, Math.floor(lugar))} kg más: pediste ${cantidad}.`);
  const pagado = pagarAlTaller(nucleo.mundo, empresaId, cantidad * PRECIO_DEL_REPUESTO_POR_KG, `repuestos:${activoId}:${ahoraMs}`, ahoraMs);
  if (!pagado) return no('La caja no alcanza para esos repuestos.');
  const op: OperacionDeActivo = { tipo: 'cargar-repuestos', id: `repuestos:${activoId}:${ahoraMs}:${cantidad}`, unidadId: nave.unidadId, kg: cantidad, enMs: ahoraMs };
  return hecho(nucleo, empresaId, personaId, activoId, 'cargo-repuestos', encolarOperacionesDeActivos(pagado, [op]));
}
