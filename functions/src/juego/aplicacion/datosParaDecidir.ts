/**
 * Los datos que un miembro necesita ver para decidir bien una acción (patrón de Isidoro, 25/12/2026): **el motor da la
 * información y los límites; la persona decide**. Cada función del miembro declara acá qué grupos de datos necesita, y quien
 * arma lo que se le cuenta (bandeja, charla) muestra esos grupos, cada uno una sola vez, cuando se le ofrece la función.
 * Nunca se cuentan rasgos ni defectos de nadie, solo hechos del mundo. Agregar una función del miembro obliga a declarar
 * acá qué datos necesita (la tabla está tipada con todos los nombres) y un test lo comprueba.
 */
import { PRECIO_DEL_REPUESTO_POR_KG, MAX_CONTRATACIONES_POR_SEMANA, MAX_DEUDA_TOTAL_CON_EL_BANCO, MAX_TASA_MENSUAL_DE_PRESTAMO, MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR } from '@light-delay/contrato';
import { MESES_DE_INDEMNIZACION, compromisosDe, contactosSimulados, type Nucleo, candidatosDe, gastoMensual, mesesDeCaja, sitioDeActivo } from '@light-delay/motor';

export const FUNCION_ACEPTAR_PEDIDO = 'aceptar-pedido';
export const FUNCION_ESPERAR_CARGA = 'esperar-carga';
export const FUNCION_MANDAR_DE_VUELTA = 'mandar-de-vuelta';
export const FUNCION_CONTRATAR = 'contratar';
export const FUNCION_DESCARTAR_CANDIDATO = 'descartar-candidato';
export const FUNCION_PUBLICAR_AVISO = 'publicar-aviso';
export const FUNCION_INFORME_DEL_CANDIDATO = 'informe-del-candidato';
export const FUNCION_GASTAR = 'gastar';
export const FUNCION_DESPEDIR = 'despedir';
export const FUNCION_CARGAR_COMBUSTIBLE = 'cargar-combustible';
export const FUNCION_REPARAR = 'reparar';
export const FUNCION_CARGAR_REPUESTOS = 'cargar-repuestos';
export const FUNCION_CONSEGUIR_NAVE = 'conseguir-nave';
export const FUNCION_PEDIR_PRESTAMO = 'pedir-prestamo';
export const FUNCION_PAGAR_PRESTAMO = 'pagar-prestamo';
export const FUNCION_ESCRIBIR_AL_CONTACTO = 'escribir-al-contacto';
export const FUNCION_ESCRIBIR_A_COMPANERO = 'escribir-a-companero';

export type GrupoDeDatos = 'finanzas' | 'equipo' | 'avisos' | 'recursos' | 'pedidos' | 'indemnizaciones' | 'contactos';

/** Qué necesita ver quien decide cada función del miembro. Tipada con todos los nombres: no se puede olvidar una. */
export const DATOS_QUE_NECESITA: Readonly<Record<typeof FUNCION_ACEPTAR_PEDIDO | typeof FUNCION_ESPERAR_CARGA | typeof FUNCION_MANDAR_DE_VUELTA | typeof FUNCION_CONTRATAR | typeof FUNCION_DESCARTAR_CANDIDATO | typeof FUNCION_PUBLICAR_AVISO | typeof FUNCION_INFORME_DEL_CANDIDATO | typeof FUNCION_GASTAR | typeof FUNCION_DESPEDIR | typeof FUNCION_ESCRIBIR_A_COMPANERO | typeof FUNCION_CARGAR_COMBUSTIBLE | typeof FUNCION_REPARAR | typeof FUNCION_CARGAR_REPUESTOS | typeof FUNCION_CONSEGUIR_NAVE | typeof FUNCION_PEDIR_PRESTAMO | typeof FUNCION_PAGAR_PRESTAMO | typeof FUNCION_ESCRIBIR_AL_CONTACTO, readonly GrupoDeDatos[]>> = {
  [FUNCION_ESCRIBIR_AL_CONTACTO]: ['contactos', 'pedidos'],
  [FUNCION_ESCRIBIR_A_COMPANERO]: ['equipo', 'recursos', 'pedidos'],
  [FUNCION_ACEPTAR_PEDIDO]: ['recursos', 'pedidos'],
  [FUNCION_ESPERAR_CARGA]: ['recursos', 'pedidos'],
  [FUNCION_MANDAR_DE_VUELTA]: ['recursos', 'pedidos'],
  [FUNCION_CONTRATAR]: ['finanzas', 'equipo', 'avisos'],
  [FUNCION_DESCARTAR_CANDIDATO]: ['avisos'],
  [FUNCION_PUBLICAR_AVISO]: ['finanzas', 'equipo', 'avisos', 'pedidos'],
  [FUNCION_INFORME_DEL_CANDIDATO]: ['avisos'],
  [FUNCION_GASTAR]: ['finanzas'],
  [FUNCION_DESPEDIR]: ['finanzas', 'equipo', 'indemnizaciones'],
  [FUNCION_CARGAR_COMBUSTIBLE]: ['finanzas', 'recursos'],
  [FUNCION_REPARAR]: ['finanzas', 'recursos'],
  [FUNCION_CARGAR_REPUESTOS]: ['finanzas', 'recursos', 'pedidos'],
  [FUNCION_CONSEGUIR_NAVE]: ['finanzas', 'recursos'],
  [FUNCION_PEDIR_PRESTAMO]: ['finanzas'],
  [FUNCION_PAGAR_PRESTAMO]: ['finanzas'],
};

const MAX_ITEMS = 8;
const nombreDe = (nucleo: Nucleo, id: string): string => nucleo.mundo.personas[id]?.nombre ?? id;
const lista = (items: readonly string[]): string => (items.length > MAX_ITEMS ? `${items.slice(0, MAX_ITEMS).join('; ')}; y ${items.length - MAX_ITEMS} más` : items.join('; '));

const finanzas = (nucleo: Nucleo, empresaId: string): string => {
  const f = nucleo.mundo.empresas[empresaId]?.finanzas;
  if (!f) return '';
  const meses = mesesDeCaja(f);
  const alcance = Number.isFinite(meses) ? `, que alcanza para ${meses.toFixed(1)} meses de gastos` : '';
  const cubrir = MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR;
  const prestamos = (nucleo.mundo.prestamos ?? []).filter((p) => p.empresaId === empresaId);
  const techo = MAX_DEUDA_TOTAL_CON_EL_BANCO;
  const deudas = ` DEUDA CON EL BANCO: ${prestamos.length ? lista(prestamos.map((p) => `${p.id} (debe ${Math.round(p.capital)} al ${(p.tasaMensual * 100).toFixed(1)} % mensual${p.mesesAtrasados ? `, con ${p.mesesAtrasados} períodos de interés sin poder pagar` : ''})`)) : 'no debe nada'}. El banco presta hasta que la deuda total llegue a ${techo} créditos y la tasa mensual no pasa de ${MAX_TASA_MENSUAL_DE_PRESTAMO * 100} %.`;
  return `FINANZAS: hay ${Math.round(f.caja)} créditos en caja y el gasto mensual (sueldos y alquileres) es ${Math.round(gastoMensual(f))}${alcance}. Para contratar, el sistema exige que la caja cubra ${cubrir === 1 ? 'un mes' : `${cubrir} meses`} de gastos con el sueldo nuevo incluido.${deudas}`;
};

const equipo = (nucleo: Nucleo, empresaId: string, ahoraMs: number): string => {
  const empresa = nucleo.mundo.empresas[empresaId];
  const miembros = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura).sort((a, b) => a.id.localeCompare(b.id));
  const sueldos = new Map((empresa?.finanzas.sueldos ?? []).map((s) => [s.id, s.mensual]));
  const quienes = miembros.map((p) => `${p.nombre} (${p.puesto ?? 'sin puesto'}${sueldos.has(p.id) ? `, cobra ${sueldos.get(p.id)}` : ''})`);
  const semana = (nucleo.mundo.contrataciones ?? []).filter((t) => t > ahoraMs - 7 * 86_400_000).length;
  return `EQUIPO: ${quienes.length ? lista(quienes) : 'nadie todavía'}. En la última semana se contrató a ${semana} persona${semana === 1 ? '' : 's'} (el sistema permite hasta ${MAX_CONTRATACIONES_POR_SEMANA} por semana).`;
};

const avisos = (nucleo: Nucleo, empresaId: string): string => {
  const abiertos = Object.values(nucleo.mundo.avisos ?? {}).filter((a) => a.empresaId === empresaId && a.estado === 'abierto');
  const candidatos = candidatosDe(nucleo.mundo, empresaId).map((c) => `${c.nombre} (${c.id}; ${c.puesto.toLowerCase()}; pide ${c.candidatura!.sueldoPedido} por mes; ${c.candidatura!.informe ? `informe escrito: "${c.candidatura!.informe.slice(0, 300)}"` : 'todavía sin informe'})`);
  const base = abiertos.length ? `AVISOS: abiertos para conseguir gente: ${lista(abiertos.map((a) => `${a.puesto} (llegaron ${a.recibidos} de ${a.esperados})`))}.` : 'AVISOS: no hay avisos abiertos.';
  return `${base} Candidatos esperando una respuesta: ${candidatos.length ? lista(candidatos) : 'ninguno'}.`;
};

const recursos = (nucleo: Nucleo, empresaId: string): string => {
  const naves = Object.values(nucleo.mundo.activos).filter((a) => a.empresaId === empresaId).sort((a, b) => a.id.localeCompare(b.id));
  const donde = (sitio: string | null): string => (sitio === 'tierra' ? 'en la Tierra' : sitio === 'luna' ? 'en la Luna' : 'viajando o en mantenimiento');
  const tanque = (a: (typeof naves)[number]): string => (a.fisica ? `, tanque ${Math.round(a.fisica.combustibleKg)} de ${Math.round(a.fisica.tanqueKg)} kg de combustible, bodega de ${Math.round(a.fisica.bodegaKg)} kg` : '');
  const estado = (a: (typeof naves)[number]): string => {
    const f = a.fisica;
    if (!f) return '';
    const fallas = (f.averias ?? []).map((x) => `${x.id} (${x.componente}; ${x.reparableABordo ? `se puede reparar a bordo con ${x.repuestosKg} kg de repuestos` : 'solo se repara en puerto'}; en el taller cuesta ${x.repuestosKg * PRECIO_DEL_REPUESTO_POR_KG} más impuesto)`);
    return `, ${f.repuestosKg ?? 0} kg de repuestos a bordo${fallas.length ? `, con fallas: ${fallas.join(' y ')}` : ', sin fallas'}`;
  };
  const deNaves = naves.map((a) => `${a.matricula} (${a.id}): ${donde(sitioDeActivo(a))}${a.pilotoId ? `, con ${nombreDe(nucleo, a.pilotoId)} a bordo` : ', sin piloto asignado'}${tanque(a)}${estado(a)}`);
  const ocupados = new Set(naves.flatMap((a) => (a.pilotoId ? [a.pilotoId] : [])));
  // Hoy el motor busca a quien pilotea por el puesto "Piloto" (a sacar cuando los puestos salgan de la plantilla del rubro).
  const libres = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura && p.puesto === 'Piloto' && !ocupados.has(p.id)).map((p) => p.nombre);
  const ofertas = (nucleo.mundo.ofertasDeNaves ?? []).map((o) => `${o.unidadId}: ${o.serie} ${o.usada ? `usada, condición ${Math.round(o.condicion * 100)} %` : 'nueva'}, de ${o.vendedor}, ${o.precio} para comprarla (más impuesto)${o.alquilerMensual ? ` o ${o.alquilerMensual} por mes para alquilarla` : ''}, tanque ${Math.round(o.tanqueKg)} kg, bodega ${Math.round(o.bodegaKg)} kg, isp ${o.ispS} s${o.aterrizar ? ', puede aterrizar' : ''}`);
  return `RECURSOS: ${naves.length ? `naves: ${lista(deNaves)}` : 'la empresa no tiene naves'}. Gente libre para pilotear: ${libres.length ? libres.join(', ') : 'nadie'}. Naves que se pueden conseguir: ${ofertas.length ? lista(ofertas) : 'ninguna por ahora'}.`;
};

const pedidos = (nucleo: Nucleo, empresaId: string, ahoraMs: number): string => {
  const abiertos = Object.values(nucleo.mundo.pedidos ?? {}).filter((p) => p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs).sort((a, b) => a.id.localeCompare(b.id));
  return `PEDIDOS: ${abiertos.length ? `abiertos hoy: ${lista(abiertos.map((p) => `${p.id} (${p.carga} a ${p.destino}, paga ${p.pago}, vence en ${Math.max(0, Math.round((p.venceMs - ahoraMs) / 3_600_000))} h)`))}` : 'no hay pedidos abiertos'}.`;
};

const indemnizaciones = (nucleo: Nucleo, empresaId: string): string => {
  const empresa = nucleo.mundo.empresas[empresaId];
  const miembros = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura).sort((a, b) => a.id.localeCompare(b.id));
  const costos = miembros.map((p) => `${p.nombre} (${p.id}): ${Math.round((empresa?.finanzas.sueldos.find((s) => s.id === p.id)?.mensual ?? 0) * MESES_DE_INDEMNIZACION)}`);
  return `DESPIDOS: despedir es irreversible: la persona deja de cobrar, se le paga en el acto una indemnización de ${MESES_DE_INDEMNIZACION === 1 ? 'un mes' : `${MESES_DE_INDEMNIZACION} meses`} de sueldo que sale de la caja, y queda fuera de la empresa. Cuánto costaría cada una: ${lista(costos)}.`;
};

const contactos = (nucleo: Nucleo): string => {
  const cs = contactosSimulados(nucleo).map((c) => `${c.nombre} (${c.id}; ${c.puesto ?? 'contacto'} de ${nucleo.mundo.empresas[c.empresaId ?? '']?.nombre ?? 'una organización'})`);
  return `CONTACTOS: personas de otras organizaciones con las que se puede hablar: ${cs.length ? lista(cs) : 'ninguna'}. Cada una responde como es: puede aceptar lo que le proponés, contraofertar o decir que no; si quiere, cambia lo que paga un pedido suyo abierto. Tu mensaje les llega con la demora de la señal y su respuesta te vuelve como un aviso tuyo.`;
};

const ARMADORES: Readonly<Record<GrupoDeDatos, (nucleo: Nucleo, empresaId: string, ahoraMs: number) => string>> = { finanzas, equipo, avisos, recursos, pedidos, indemnizaciones, contactos };
const ORDEN: readonly GrupoDeDatos[] = ['finanzas', 'equipo', 'avisos', 'recursos', 'pedidos', 'indemnizaciones', 'contactos'];

/** Los grupos de datos que hacen falta para decidir esas funciones (cada uno una sola vez, siempre en el mismo orden). */
export function gruposParaDecidir(funciones: readonly string[]): readonly GrupoDeDatos[] {
  const pedidos = new Set(funciones.flatMap((f) => DATOS_QUE_NECESITA[f as keyof typeof DATOS_QUE_NECESITA] ?? []));
  return ORDEN.filter((g) => pedidos.has(g));
}

/** Lo que se le cuenta a quien puede ejecutar esas funciones, para que decida con los datos en la mano. */
export function datosParaDecidir(nucleo: Nucleo, empresaId: string, ahoraMs: number, funciones: readonly string[], personaId?: string): readonly string[] {
  // El modelo completo de la empresa, siempre: quien decide no puede hacerlo con partes faltantes (las funciones solo dicen qué puede hacer).
  void funciones;
  const deLaEmpresa = ORDEN.map((g) => ARMADORES[g](nucleo, empresaId, ahoraMs)).filter((t) => t !== '');
  const propios = personaId ? compromisos(nucleo, personaId, ahoraMs) : '';
  return propios ? [propios, ...deLaEmpresa] : deLaEmpresa;
}

/**
 * Lo que la persona se anotó para acordarse (sus despertadores con nota), sea cual sea la función que use: el compromiso es suyo
 * y es quien tiene que ver si todavía se puede cumplir. Si ya no se puede, avisarle al jefe o a la jefa es cosa suya.
 */
const compromisos = (nucleo: Nucleo, personaId: string, ahoraMs: number): string => {
  const mios = compromisosDe(nucleo, personaId, ahoraMs);
  if (!mios.length) return '';
  const hora = (ms: number) => new Date(ms).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' });
  return `COMPROMISOS: te anotaste para acordarte: ${lista(mios.slice(0, 5).map((c) => `"${c.nota.slice(0, 160)}" (te despiertan el ${hora(c.en)}${c.pedidaMs !== undefined ? `; lo habías pedido para el ${hora(c.pedidaMs)}` : ''})`))}. Si alguno ya no se puede cumplir, avisale a tu jefe o jefa.`;
};
