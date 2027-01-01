import { PRECIO_DEL_REPUESTO_POR_KG } from '@light-delay/contrato';
/**
 * Lo que un miembro despertado puede hacer con las cosas del mundo de las que se le avisó (etapa 6b-2, propuesta).
 * Las acciones son las del motor (aceptar un pedido, esperar carga o mandar de vuelta una nave); quién las hace no lo decide
 * ninguna tabla: se le ofrecen a quien se despierta por una novedad que trata de esa cosa (su entidad), y él decide como
 * persona si le toca, si lo resuelve, si lo pasa o si le consulta al dueño. El motor solo valida que sea de la empresa y que
 * la acción siga siendo posible. La IA propone, el motor dispone.
 */
import type { Funcion, SalidaDeDespertar } from '@light-delay/contrato';
import { type Criterios, type Nucleo, faltanteParaVolver, escribirACompaneroDespierto, contactosSimulados, escribirAlContactoDespierto, calculoDeSalidaDeNave, aceptarPedidoDespierto, cargarCombustibleDespierto, repararAveriaDespierto, cargarRepuestosDespierto, conseguirNaveDespierto, pagarPrestamoDespierto, pedirPrestamoDespierto, aplicarDecisionDeNave, candidatosDe, conQueCumplirElPedido, contratarDespierto, descartarDespierto, despedirDespierto, informeDespierto, navesEsperandoDecision, origenDe, publicarAvisoDespierto, queFaltaParaElPedido, sitioDeActivo } from '@light-delay/motor';

import { FUNCION_GASTAR, FUNCION_ACEPTAR_PEDIDO, FUNCION_CONTRATAR, FUNCION_DESCARTAR_CANDIDATO, FUNCION_CARGAR_COMBUSTIBLE, FUNCION_REPARAR, FUNCION_CARGAR_REPUESTOS, FUNCION_CONSEGUIR_NAVE, FUNCION_PAGAR_PRESTAMO, FUNCION_PEDIR_PRESTAMO, FUNCION_DESPEDIR, FUNCION_ESPERAR_CARGA, FUNCION_ESCRIBIR_AL_CONTACTO, FUNCION_ESCRIBIR_A_COMPANERO, FUNCION_INFORME_DEL_CANDIDATO, FUNCION_MANDAR_DE_VUELTA, FUNCION_PUBLICAR_AVISO, datosParaDecidir } from './datosParaDecidir.js';

export { FUNCION_REPARAR, FUNCION_CARGAR_REPUESTOS, FUNCION_ESCRIBIR_A_COMPANERO, FUNCION_ESCRIBIR_AL_CONTACTO, FUNCION_CARGAR_COMBUSTIBLE, FUNCION_CONSEGUIR_NAVE, FUNCION_PAGAR_PRESTAMO, FUNCION_PEDIR_PRESTAMO, FUNCION_ACEPTAR_PEDIDO, FUNCION_CONTRATAR, FUNCION_DESCARTAR_CANDIDATO, FUNCION_DESPEDIR, FUNCION_ESPERAR_CARGA, FUNCION_INFORME_DEL_CANDIDATO, FUNCION_MANDAR_DE_VUELTA, FUNCION_PUBLICAR_AVISO };

export const catalogoDelGasto = (): Funcion[] => [
  {
    nombre: FUNCION_GASTAR,
    descripcion: 'Pedir plata de la caja de la empresa para algo que el jefe o la jefa te pidió.',
    estado: 'disponible',
    parametros: { monto: 'numero', concepto: 'texto' },
  },
];

export function catalogoDelPedido(disponible: boolean, motivoNoDisponible = 'No hay nave y piloto libres.'): Funcion[] {
  return [
    {
      nombre: FUNCION_ACEPTAR_PEDIDO,
      descripcion: 'Aceptar el pedido ahora y mandar la nave y el piloto libres a cumplirlo. Una nave puede llevar varios pedidos en el mismo vuelo si van del mismo lugar al mismo destino y entran en su bodega: en "tambien" poné los otros ids de pedido, separados por coma (opcional).',
      estado: disponible ? 'disponible' : 'no-disponible',
      ...(disponible ? {} : { motivoNoDisponible: motivoNoDisponible.slice(0, 200) }),
      parametros: { pedidoId: 'texto', tambien: 'texto' },
    },
  ];
}

/** Conseguir a alguien nuevo: el puesto lo elige quien publica, según lo que le falta a la empresa. */
const catalogoDelAviso = (): Funcion[] => [
  {
    nombre: FUNCION_PUBLICAR_AVISO,
    descripcion: 'Publicar un aviso para conseguir a alguien (un piloto, por ejemplo). Sin aviso abierto no llega ningún candidato: es el primer paso, no hay que esperar a que haya. Llegan de a uno, con el sueldo que pide cada uno. Un solo aviso abierto por puesto.',
    estado: 'disponible',
    parametros: { puesto: 'texto' },
  },
];

const catalogoDeLaNave = (): Funcion[] => [
  { nombre: FUNCION_ESPERAR_CARGA, descripcion: 'Dejar la nave en la Luna esperando que aparezca una carga para traer de vuelta.', estado: 'disponible', parametros: { activoId: 'texto' } },
  { nombre: FUNCION_MANDAR_DE_VUELTA, descripcion: 'Mandar la nave vacía de vuelta a la Tierra, sin esperar más.', estado: 'disponible', parametros: { activoId: 'texto' } },
];

const catalogoDelCombustible = (): Funcion[] => [
  {
    nombre: FUNCION_CARGAR_COMBUSTIBLE,
    descripcion: 'Cargar combustible a una nave de la empresa parada en la Tierra o en la Luna, en la estación de ese lugar. Decidís cuántos kg: el necesario y no de más (más combustible es más masa). Se paga el precio de la estación, que sube cuando le queda poco, más el impuesto.',
    estado: 'disponible',
    parametros: { activoId: 'texto', kg: 'numero' },
  },
];

const catalogoDeReparar = (): Funcion[] => [
  {
    nombre: FUNCION_REPARAR,
    descripcion: 'Reparar una falla de una nave (ver RECURSOS). Algunas se arreglan a bordo, también en vuelo, si lleva los repuestos; otras no. En puerto se arregla cualquiera: si no hay repuestos propios, la hace el taller y se paga.',
    estado: 'disponible',
    parametros: { activoId: 'texto', averiaId: 'texto' },
  },
];

const catalogoDeRepuestos = (): Funcion[] => [
  {
    nombre: FUNCION_CARGAR_REPUESTOS,
    descripcion: `Subir repuestos a una nave parada en la Tierra o en la Luna, para poder reparar a bordo. Decidís cuántos kg: ocupan bodega y son masa que gasta combustible. El taller los cobra ${PRECIO_DEL_REPUESTO_POR_KG} por kg más impuesto.`,
    estado: 'disponible',
    parametros: { activoId: 'texto', kg: 'numero' },
  },
];

const catalogoDeNaves = (): Funcion[] => [
  {
    nombre: FUNCION_CONSEGUIR_NAVE,
    descripcion: 'Conseguir una nave de las que se ofrecen (están en RECURSOS): comprarla, con el impuesto, o alquilarla por un monto mensual. Elegís cuál, de qué modo y, si querés, dejás cláusulas en palabras (por ejemplo "con revisión antes de entregarla"). Se paga con la caja de la empresa; sin nave no hay vuelos.',
    estado: 'disponible',
    parametros: { unidadId: 'texto', modo: 'texto', clausulas: 'texto' },
  },
];

const catalogoDelBanco = (hayDeuda: boolean): Funcion[] => [
  {
    nombre: FUNCION_PEDIR_PRESTAMO,
    descripcion: 'Pedirle un crédito al banco: decidís el monto, la tasa mensual (fracción decimal: 0,02 es el 2 %) y cláusulas en palabras si querés. Techo duro: deuda total hasta 1.000.000 de créditos y tasa hasta 0,03. El banco cobra el interés y lleva los atrasos.',
    estado: 'disponible',
    parametros: { monto: 'numero', tasaMensual: 'numero', clausulas: 'texto' },
  },
  { nombre: FUNCION_PAGAR_PRESTAMO, descripcion: 'Devolverle capital al banco de una deuda de la empresa (está en FINANZAS con su id): baja la deuda lo que pagás y el interés se calcula sobre lo que queda. Sale de la caja.', ...(hayDeuda ? { estado: 'disponible' as const } : { estado: 'no-disponible' as const, motivoNoDisponible: 'La empresa no debe nada al banco.' }), parametros: { acuerdoId: 'texto', monto: 'numero' } },
];

export const catalogoDelContacto = (): Funcion[] => [
  {
    nombre: FUNCION_ESCRIBIR_AL_CONTACTO,
    descripcion: 'Escribirle a una persona de otra organización (cliente, banco, taller...) para regatear lo que paga un pedido o consultarle algo. Hablar no cambia nada en la empresa: un crédito, una nave o un pago solo existen si lo hacés con su función (pedir-prestamo, conseguir-nave…).',
    estado: 'disponible',
    parametros: { contactoId: 'texto', texto: 'texto' },
  },
];

/** Los modelos acortan los ids ("prestamo-inicial" por "acu:prestamo-inicial:e-jugador"): si lo que dijo identifica una sola deuda de la empresa, es esa; si no, queda tal cual y el motor lo rechaza. */
export function deudaPorNombre(deudas: readonly { readonly id: string }[], dicho: string): string {
  const d = dicho.trim();
  if (deudas.some((x) => x.id === d)) return d;
  if (d === '' && deudas.length === 1) return deudas[0]!.id;
  const parecidas = d === '' ? [] : deudas.filter((x) => x.id.includes(d) || d.includes(x.id));
  return parecidas.length === 1 ? parecidas[0]!.id : d;
}

/** ¿El mensaje va dirigido al id de un compañero del equipo (y no al jefe)? */
export function esMensajeParaCompanero(salida: { readonly mensaje?: { readonly para: string } | undefined; readonly preguntaAlDueno?: unknown; readonly accion?: unknown }, miembros: readonly { readonly id: string }[], personaId: string): boolean {
  const para = salida.mensaje?.para;
  return !!para && salida.preguntaAlDueno === undefined && para !== personaId && miembros.some((m) => m.id === para);
}

const catalogoDelCompanero = (companeros: readonly { readonly id: string; readonly nombre: string; readonly puesto?: string | undefined }[]): Funcion[] => [
  {
    nombre: FUNCION_ESCRIBIR_A_COMPANERO,
    descripcion: `Escribirle a un compañero del equipo (no al jefe) para avisarle o pedirle algo que depende de él o ella: plata, combustible, naves, gente. Le llega a su bandeja y decide como persona. Compañeros: ${companeros.map((c) => `${c.id} (${c.nombre})`).join('; ')}.`,
    estado: 'disponible',
    parametros: { companeroId: 'texto', texto: 'texto' },
  },
];

const catalogoDelDespido = (): Funcion[] => [
  {
    nombre: FUNCION_DESPEDIR,
    descripcion: 'Despedir a una persona del equipo: deja de cobrar, se le paga en el acto una indemnización que sale de la caja y queda fuera de la empresa. No se puede deshacer. Es una decisión crítica: podés resolverla vos o, si te parece, consultarle antes a tu jefe o jefa con "preguntaAlDueno".',
    estado: 'disponible',
    parametros: { personaId: 'texto' },
  },
];

const catalogoDelInforme = (): Funcion[] => [
  {
    nombre: FUNCION_INFORME_DEL_CANDIDATO,
    descripcion: 'Dejar escrito tu informe sobre un candidato que todavía no tiene uno, con tus palabras y tu criterio: qué impresión te dio y qué recomendás. Queda en su ficha y lo puede leer quien decida contratarlo.',
    estado: 'disponible',
    parametros: { candidatoId: 'texto', informe: 'texto' },
  },
];

const catalogoDelCandidato = (): Funcion[] => [
  { nombre: FUNCION_CONTRATAR, descripcion: 'Contratar al candidato: pasa a trabajar en la empresa con el sueldo que pide, que se suma al gasto mensual. Los demás candidatos de ese aviso quedan descartados.', estado: 'disponible', parametros: { candidatoId: 'texto' } },
  { nombre: FUNCION_DESCARTAR_CANDIDATO, descripcion: 'Descartar al candidato: no cuesta nada y el aviso sigue con los otros.', estado: 'disponible', parametros: { candidatoId: 'texto' } },
];

export function textoDelCandidato(c: { readonly id: string; readonly nombre: string; readonly puesto?: string; readonly candidatura?: { readonly sueldoPedido?: number | undefined; readonly informe?: string | undefined } }, entrevista?: string | null): string {
  // Del candidato solo se cuenta lo que se vio en la entrevista (nunca sus rasgos ni defectos): qué opina de eso lo decide quien lo evalúa.
  const visto = !c.candidatura?.informe && entrevista ? ` En la entrevista se notó: ${entrevista}` : '';
  const informe = c.candidatura?.informe ? ` Informe que se hizo: ${c.candidatura.informe}` : ' Todavía no tiene informe.';
  return `Candidato ${c.nombre} (${c.id}) para ${c.puesto ?? 'un puesto'}: pide ${c.candidatura?.sueldoPedido ?? '?'} créditos por mes.${visto}${informe}`;
}

/** Un pedido abierto que hoy no se puede cumplir: se cuenta qué recursos faltan (sin decir qué puesto los cubre). */
export function textoDelPedidoSinCumplir(nucleo: Nucleo, pedidoId: string, faltan: readonly string[]): string {
  const p = nucleo.mundo.pedidos?.[pedidoId];
  if (!p) return `Hay un pedido (${pedidoId}) que hoy no se puede cumplir.`;
  const horas = Math.max(0, Math.round((p.venceMs - nucleo.avanzadoHasta) / 3_600_000));
  return `El pedido ${p.id}: ${p.carga} de ${p.cliente}, ${p.kg} kg, de ${origenDe(p)} a ${p.destino}, paga ${p.pago} créditos y vence en ${horas} horas.${p.causa ? ` Por qué lo pide: ${p.causa}.` : ''} Hoy no se puede cumplir: falta ${faltan.join(' y ')}.`;
}

export function textoDelPedido(nucleo: Nucleo, pedidoId: string): string {
  const p = nucleo.mundo.pedidos?.[pedidoId];
  if (!p) return `Hay un pedido nuevo (${pedidoId}).`;
  const horas = Math.max(0, Math.round((p.venceMs - nucleo.avanzadoHasta) / 3_600_000));
  // La calculadora de salidas, ya consultada: lo que el vuelo gastaría con la nave que lo cumpliría.
  const con = conQueCumplirElPedido(nucleo.mundo, pedidoId);
  const nave = con ? nucleo.mundo.activos[con.activoId] : undefined;
  const calculo = nave ? calculoDeSalidaDeNave(nave, origenDe(p), p.destino, p.kg, nucleo.avanzadoHasta) : undefined;
  const gasto = calculo ? ` Según la calculadora de salidas, el vuelo pide ${Math.round(calculo.deltaVMs)} m/s de delta V y unos ${calculo.combustibleNecesarioKg} kg de combustible (la nave tiene ${Math.round(calculo.combustibleABordoKg)} kg a bordo).` : '';
  const causa = p.causa ? ` Por qué lo pide: ${p.causa}.` : '';
  return `El pedido ${p.id}: ${p.carga} de ${p.cliente}, ${p.kg} kg, de ${origenDe(p)} a ${p.destino}, paga ${p.pago} créditos y vence en ${horas} horas.${causa} Hay una nave y un piloto libres para cumplirlo.${gasto}`;
}

export function textoDeLaNave(nucleo: Nucleo, activoId: string, desdeMs: number | undefined): string {
  const n = nucleo.mundo.activos[activoId];
  const horas = desdeMs === undefined ? null : Math.max(0, Math.round((nucleo.avanzadoHasta - desdeMs) / 3_600_000));
  return `La nave ${n?.matricula ?? activoId} (${activoId}) terminó de descargar en la Luna${horas === null ? '' : ` hace ${horas} horas`} y no tiene carga para traer de vuelta. Se puede dejar esperando una carga o mandar vacía a la Tierra.${n ? ` ${faltanteParaVolver(n, nucleo.avanzadoHasta)?.texto ?? 'Le alcanza el combustible para volver vacía.'}` : ''}`;
}

/** Todas las funciones que el juego le puede ofrecer a un miembro de una empresa (para que el modelo marque cuáles son de cada puesto). */
export function catalogoCompleto(): Funcion[] {
  return [...catalogoDelGasto(), ...catalogoDelPedido(true), ...catalogoDelAviso(), ...catalogoDeLaNave(), ...catalogoDelCandidato(), ...catalogoDelInforme(), ...catalogoDelDespido(), ...catalogoDelContacto(), ...catalogoDelCombustible(), ...catalogoDeReparar(), ...catalogoDeRepuestos(), ...catalogoDelBanco(true), ...catalogoDeNaves()];
}

export interface AccionesOfrecidas {
  readonly catalogo: Funcion[];
  /** Lo que se le cuenta al miembro de lo que puede hacer (vacío si no hay nada). */
  readonly texto: string;
  /** Los datos que necesita para decidir esas acciones (uno por grupo; ver `datosParaDecidir`). */
  readonly datos: readonly string[];
  /** Lo que el motor aplica con lo que propuso, o `null` si no propuso ninguna acción de las ofrecidas. */
  readonly aplicar: (salida: SalidaDeDespertar, personaId: string, ahoraMs: number, criterios: Criterios) => ((n: Nucleo) => ReturnType<typeof aceptarPedidoDespierto>) | null;
}

/** Una función del catálogo, disponible si hay sobre qué usarla; si no, "no disponible" con el motivo (nunca se la saca del catálogo). */
const segunHaya = (fs: Funcion[], hay: boolean, motivo: string): Funcion[] => (hay ? fs : fs.map((f) => ({ ...f, estado: 'no-disponible' as const, motivoNoDisponible: motivo })));

/** Las acciones del motor que se pueden hacer hoy con las cosas que mencionan las novedades de un miembro. */
export function accionesParaEntidades(nucleo: Nucleo, empresaId: string, entidades: readonly { readonly tipo: string; readonly id: string }[], ahoraMs: number, opciones: { readonly enCharla?: boolean; readonly entrevistas?: Readonly<Record<string, string>>; readonly propias?: readonly Funcion[]; readonly personaId?: string } = {}): AccionesOfrecidas {
  const abiertos = [...new Set(entidades.filter((e) => e.tipo === 'pedido').map((e) => e.id))].filter((id) => {
    const p = nucleo.mundo.pedidos?.[id];
    return p && p.empresaId === empresaId && p.estado === 'abierto' && p.venceMs > ahoraMs;
  });
  const pedidos = abiertos.filter((id) => conQueCumplirElPedido(nucleo.mundo, id) !== null);
  const sinCumplir = abiertos.flatMap((id) => {
    const faltan = queFaltaParaElPedido(nucleo.mundo, id);
    return faltan.length ? [{ id, faltan }] : [];
  });
  const esperando = navesEsperandoDecision(nucleo, empresaId);
  const naves = [...new Set(entidades.filter((e) => e.tipo === 'activo').map((e) => e.id))].flatMap((id) => {
    const n = esperando.find((x) => x.activoId === id);
    return n ? [n] : [];
  });
  const avisosMencionados = new Set(entidades.filter((e) => e.tipo === 'aviso').map((e) => e.id));
  const personasMencionadas = new Set(entidades.filter((e) => e.tipo === 'persona').map((e) => e.id));
  const candidatos = candidatosDe(nucleo.mundo, empresaId).filter((c) => personasMencionadas.has(c.id) || (c.candidatura && avisosMencionados.has(c.candidatura.avisoId)));
  const miembros = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === empresaId && !p.candidatura);
  const ofertas = nucleo.mundo.ofertasDeNaves ?? [];
  const navesConTanque = Object.values(nucleo.mundo.activos).filter((a) => a.empresaId === empresaId && a.fisica && a.unidadId && sitioDeActivo(a) !== null);
  const navesConFalla = Object.values(nucleo.mundo.activos).filter((a) => a.empresaId === empresaId && a.fisica?.averias?.length);
  // El catálogo es siempre completo (patrón único): cada función está, y si hoy no hay sobre qué usarla sale "no disponible" con el motivo.
  const hayDeuda = (nucleo.mundo.prestamos ?? []).some((p) => p.empresaId === empresaId);
  const catalogo: Funcion[] = [
    ...catalogoDelGasto(),
    ...(pedidos.length ? catalogoDelPedido(true) : catalogoDelPedido(false, sinCumplir.length ? `Falta ${sinCumplir[0]!.faltan.join(' y ')}.` : 'No hay pedidos abiertos que se puedan cumplir ahora.')),
    ...catalogoDelAviso(),
    ...segunHaya(catalogoDeLaNave(), naves.length > 0, 'No hay naves esperando una decisión.'),
    ...segunHaya(catalogoDelCandidato(), candidatos.length > 0, 'No hay candidatos esperando una respuesta.'),
    ...segunHaya(catalogoDelInforme(), candidatos.some((c) => !c.candidatura?.informe), 'No hay candidatos sin informe.'),
    ...segunHaya(catalogoDelDespido(), miembros.length > 0, 'No hay a quién despedir.'),
    ...segunHaya(catalogoDelCompanero(miembros.filter((m) => m.id !== opciones.personaId)), miembros.some((m) => m.id !== opciones.personaId), 'No tenés compañeros en el equipo.'),
    ...segunHaya(catalogoDelContacto(), contactosSimulados(nucleo).length > 0, 'No hay personas de otras organizaciones con las que hablar.'),
    ...segunHaya(catalogoDelCombustible(), navesConTanque.length > 0, 'La empresa no tiene naves con tanque.'),
    ...segunHaya(catalogoDeReparar(), navesConFalla.length > 0, 'Ninguna nave tiene fallas.'),
    ...segunHaya(catalogoDeRepuestos(), navesConTanque.length > 0, 'No hay naves en puerto a las que subir repuestos.'),
    ...catalogoDelBanco(hayDeuda),
    ...segunHaya(catalogoDeNaves(), ofertas.length > 0, 'No hay naves en oferta ahora.'),
  ];
  const datos = datosParaDecidir(nucleo, empresaId, ahoraMs, [...catalogo, ...(opciones.propias ?? [])].map((f) => f.nombre), opciones.personaId);
  const partes = [...pedidos.map((id) => textoDelPedido(nucleo, id)), ...sinCumplir.map((x) => textoDelPedidoSinCumplir(nucleo, x.id, x.faltan)), ...naves.map((n) => textoDeLaNave(nucleo, n.activoId, n.desdeMs)), ...candidatos.map((c) => textoDelCandidato(c, opciones.entrevistas?.[c.id]))];
  const texto = partes.length
    ? `Con lo que te llegó, hoy se puede actuar así. ${partes.join(' ')} Actuar es cosa de quien le toca según su puesto; quien no es el indicado avisa a quien corresponde.`
    : '';
  return {
    catalogo,
    texto,
    datos,
    aplicar: (salida, personaId, ahora, criterios) => {
      const a = salida.accion;
      // Un mensaje dirigido al id de un compañero es un mensaje directo a su bandeja (no una acción ni un aviso al jefe).
      if (!a) return esMensajeParaCompanero(salida, miembros, personaId) ? (n) => escribirACompaneroDespierto(n, empresaId, personaId, salida.mensaje!.para, salida.mensaje!.texto) : null;
      if (a.funcion === FUNCION_ACEPTAR_PEDIDO) {
        const id = String(a.argumentos['pedidoId'] ?? '');
        const tambien = String(a.argumentos['tambien'] ?? '').split(',').map((x) => x.trim()).filter((x) => x && x !== id);
        return pedidos.includes(id) && tambien.every((t) => pedidos.includes(t)) ? (n) => aceptarPedidoDespierto(n, id, personaId, ahora, criterios, tambien) : null;
      }
      if (a.funcion === FUNCION_ESCRIBIR_AL_CONTACTO) {
        const contactoId = String(a.argumentos['contactoId'] ?? '');
        const texto = String(a.argumentos['texto'] ?? '');
        return opciones.enCharla || abiertos.length ? (n) => escribirAlContactoDespierto(n, empresaId, personaId, contactoId, texto, ahora) : null;
      }
      if (a.funcion === FUNCION_PUBLICAR_AVISO) {
        const puesto = String(a.argumentos['puesto'] ?? '');
        return sinCumplir.length || opciones.enCharla ? (n) => publicarAvisoDespierto(n, empresaId, personaId, puesto, ahora) : null;
      }
      if (a.funcion === FUNCION_ESCRIBIR_A_COMPANERO) {
        const id = String(a.argumentos['companeroId'] ?? '');
        return miembros.some((m) => m.id === id) ? (n) => escribirACompaneroDespierto(n, empresaId, personaId, id, String(a.argumentos['texto'] ?? '')) : null;
      }
      if (a.funcion === FUNCION_DESPEDIR) {
        const id = String(a.argumentos['personaId'] ?? '');
        return opciones.enCharla && miembros.some((m) => m.id === id) ? (n) => despedirDespierto(n, empresaId, personaId, id) : null;
      }
      if (a.funcion === FUNCION_PEDIR_PRESTAMO) {
        const clausulas = String(a.argumentos['clausulas'] ?? '').split(/[;\n]/).map((c) => c.trim()).filter(Boolean);
        return opciones.enCharla || sinCumplir.length ? (n) => pedirPrestamoDespierto(n, empresaId, personaId, Number(a.argumentos['monto']), Number(a.argumentos['tasaMensual']), clausulas, ahora) : null;
      }
      if (a.funcion === FUNCION_PAGAR_PRESTAMO) {
        const deudas = (nucleo.mundo.prestamos ?? []).filter((p) => p.empresaId === empresaId);
        return (opciones.enCharla || sinCumplir.length) && deudas.length ? (n) => pagarPrestamoDespierto(n, empresaId, personaId, deudaPorNombre(deudas, String(a.argumentos['acuerdoId'] ?? '')), Number(a.argumentos['monto']), ahora) : null;
      }
      if (a.funcion === FUNCION_CONSEGUIR_NAVE) {
        const clausulas = String(a.argumentos['clausulas'] ?? '').split(/[;\n]/).map((c) => c.trim()).filter(Boolean);
        return (opciones.enCharla || sinCumplir.length || !naves.length) && ofertas.length ? (n) => conseguirNaveDespierto(n, empresaId, personaId, String(a.argumentos['unidadId'] ?? ''), String(a.argumentos['modo'] ?? ''), clausulas, ahora) : null;
      }
      if (a.funcion === FUNCION_CARGAR_COMBUSTIBLE) {
        const id = String(a.argumentos['activoId'] ?? '');
        const kg = Number(a.argumentos['kg']);
        return (opciones.enCharla || sinCumplir.length) && navesConTanque.some((n) => n.id === id) ? (n) => cargarCombustibleDespierto(n, empresaId, personaId, id, kg, ahora) : null;
      }
      if (a.funcion === FUNCION_REPARAR) {
        const id = String(a.argumentos['activoId'] ?? '');
        return navesConFalla.some((n) => n.id === id) ? (n) => repararAveriaDespierto(n, empresaId, personaId, id, String(a.argumentos['averiaId'] ?? ''), ahora) : null;
      }
      if (a.funcion === FUNCION_CARGAR_REPUESTOS) {
        const id = String(a.argumentos['activoId'] ?? '');
        return navesConTanque.some((n) => n.id === id) ? (n) => cargarRepuestosDespierto(n, empresaId, personaId, id, Number(a.argumentos['kg']), ahora) : null;
      }
      if (a.funcion === FUNCION_INFORME_DEL_CANDIDATO) {
        const id = String(a.argumentos['candidatoId'] ?? '');
        const informe = String(a.argumentos['informe'] ?? '');
        return candidatos.some((c) => c.id === id) ? (n) => informeDespierto(n, empresaId, personaId, id, informe) : null;
      }
      if (a.funcion === FUNCION_CONTRATAR || a.funcion === FUNCION_DESCARTAR_CANDIDATO) {
        const id = String(a.argumentos['candidatoId'] ?? '');
        if (!candidatos.some((c) => c.id === id)) return null;
        return a.funcion === FUNCION_CONTRATAR ? (n) => contratarDespierto(n, empresaId, personaId, id, ahora) : (n) => descartarDespierto(n, empresaId, personaId, id);
      }
      const activoId = String(a.argumentos['activoId'] ?? '');
      if (!naves.some((n) => n.activoId === activoId)) return null;
      if (a.funcion === FUNCION_ESPERAR_CARGA) return (n) => aplicarDecisionDeNave(n, activoId, personaId, { decision: 'esperar' }, ahora);
      if (a.funcion === FUNCION_MANDAR_DE_VUELTA) return (n) => aplicarDecisionDeNave(n, activoId, personaId, { decision: 'volver' }, ahora);
      return null;
    },
  };
}

/** Lo que se notó en la entrevista de cada candidato de la empresa (como mucho unos pocos): barato, sale de la ficha. Lo que falle se omite. */
export async function entrevistasDe(nucleo: Nucleo, empresaId: string, entrevistaDe: ((mundoId: string, personaId: string) => Promise<string | null>) | undefined, mundoId: string): Promise<Record<string, string>> {
  if (!entrevistaDe) return {};
  const hechas = await Promise.all(candidatosDe(nucleo.mundo, empresaId).slice(0, 5).map(async (c) => [c.id, await entrevistaDe(mundoId, c.id).catch(() => null)] as const));
  return Object.fromEntries(hechas.flatMap(([id, t]) => (t ? [[id, t]] : [])));
}
