/**
 * Lo que un miembro despertado puede hacer con las cosas del mundo de las que se le avisó (etapa 6b-2, propuesta).
 * Las acciones son las del motor (aceptar un pedido, esperar carga o mandar de vuelta una nave); quién las hace no lo decide
 * ninguna tabla: se le ofrecen a quien se despierta por una novedad que trata de esa cosa (su entidad), y él decide como
 * persona si le toca, si lo resuelve, si lo pasa o si le consulta al dueño. El motor solo valida que sea de la empresa y que
 * la acción siga siendo posible. La IA propone, el motor dispone.
 */
import type { Funcion, SalidaDeDespertar } from '@light-delay/contrato';
import { type Criterios, type Nucleo, aceptarPedidoDespierto, aplicarDecisionDeNave, candidatosDe, conQueCumplirElPedido, contratarDespierto, descartarDespierto, navesEsperandoDecision, origenDe, publicarAvisoDespierto, queFaltaParaElPedido } from '@light-delay/motor';

export const FUNCION_ACEPTAR_PEDIDO = 'aceptar-pedido';
export const FUNCION_ESPERAR_CARGA = 'esperar-carga';
export const FUNCION_MANDAR_DE_VUELTA = 'mandar-de-vuelta';
export const FUNCION_CONTRATAR = 'contratar';
export const FUNCION_DESCARTAR_CANDIDATO = 'descartar-candidato';
export const FUNCION_PUBLICAR_AVISO = 'publicar-aviso';

export function catalogoDelPedido(disponible: boolean, motivoNoDisponible = 'No hay nave y piloto libres.'): Funcion[] {
  return [
    {
      nombre: FUNCION_ACEPTAR_PEDIDO,
      descripcion: 'Aceptar el pedido ahora y mandar la nave y el piloto libres a cumplirlo.',
      estado: disponible ? 'disponible' : 'no-disponible',
      ...(disponible ? {} : { motivoNoDisponible: motivoNoDisponible.slice(0, 200) }),
      parametros: { pedidoId: 'texto' },
    },
  ];
}

/** Conseguir a alguien nuevo: el puesto lo elige quien publica, según lo que le falta a la empresa. */
const catalogoDelAviso = (): Funcion[] => [
  {
    nombre: FUNCION_PUBLICAR_AVISO,
    descripcion: 'Publicar un aviso para conseguir a alguien que la empresa necesita: llegan postulantes de a uno, con el sueldo que pide cada uno, y después se contrata o se descarta. Puede haber un solo aviso abierto por puesto.',
    estado: 'disponible',
    parametros: { puesto: 'texto' },
  },
];

const catalogoDeLaNave = (): Funcion[] => [
  { nombre: FUNCION_ESPERAR_CARGA, descripcion: 'Dejar la nave en la Luna esperando que aparezca una carga para traer de vuelta.', estado: 'disponible', parametros: { activoId: 'texto' } },
  { nombre: FUNCION_MANDAR_DE_VUELTA, descripcion: 'Mandar la nave vacía de vuelta a la Tierra, sin esperar más.', estado: 'disponible', parametros: { activoId: 'texto' } },
];

const catalogoDelCandidato = (): Funcion[] => [
  { nombre: FUNCION_CONTRATAR, descripcion: 'Contratar al candidato: pasa a trabajar en la empresa con el sueldo que pide, que se suma al gasto mensual. Los demás candidatos de ese aviso quedan descartados.', estado: 'disponible', parametros: { candidatoId: 'texto' } },
  { nombre: FUNCION_DESCARTAR_CANDIDATO, descripcion: 'Descartar al candidato: no cuesta nada y el aviso sigue con los otros.', estado: 'disponible', parametros: { candidatoId: 'texto' } },
];

export function textoDelCandidato(c: { readonly id: string; readonly nombre: string; readonly puesto?: string; readonly candidatura?: { readonly sueldoPedido?: number | undefined; readonly informe?: string | undefined } }): string {
  const informe = c.candidatura?.informe ? ` Informe que se hizo: ${c.candidatura.informe}` : '';
  return `Candidato ${c.nombre} (${c.id}) para ${c.puesto ?? 'un puesto'}: pide ${c.candidatura?.sueldoPedido ?? '?'} créditos por mes.${informe}`;
}

/** Un pedido abierto que hoy no se puede cumplir: se cuenta qué recursos faltan (sin decir qué puesto los cubre). */
export function textoDelPedidoSinCumplir(nucleo: Nucleo, pedidoId: string, faltan: readonly string[]): string {
  const p = nucleo.mundo.pedidos?.[pedidoId];
  if (!p) return `Hay un pedido (${pedidoId}) que hoy no se puede cumplir.`;
  const horas = Math.max(0, Math.round((p.venceMs - nucleo.avanzadoHasta) / 3_600_000));
  return `El pedido ${p.id}: ${p.carga} de ${p.cliente}, ${p.kg} kg, de ${origenDe(p)} a ${p.destino}, paga ${p.pago} créditos y vence en ${horas} horas. Hoy no se puede cumplir: falta ${faltan.join(' y ')}.`;
}

export function textoDelPedido(nucleo: Nucleo, pedidoId: string): string {
  const p = nucleo.mundo.pedidos?.[pedidoId];
  if (!p) return `Hay un pedido nuevo (${pedidoId}).`;
  const horas = Math.max(0, Math.round((p.venceMs - nucleo.avanzadoHasta) / 3_600_000));
  return `El pedido ${p.id}: ${p.carga} de ${p.cliente}, ${p.kg} kg, de ${origenDe(p)} a ${p.destino}, paga ${p.pago} créditos y vence en ${horas} horas. Hay una nave y un piloto libres para cumplirlo.`;
}

export function textoDeLaNave(nucleo: Nucleo, activoId: string, desdeMs: number | undefined): string {
  const n = nucleo.mundo.activos[activoId];
  const horas = desdeMs === undefined ? null : Math.max(0, Math.round((nucleo.avanzadoHasta - desdeMs) / 3_600_000));
  return `La nave ${n?.matricula ?? activoId} (${activoId}) terminó de descargar en la Luna${horas === null ? '' : ` hace ${horas} horas`} y no tiene carga para traer de vuelta. Se puede dejar esperando una carga o mandar vacía a la Tierra.`;
}

export interface AccionesOfrecidas {
  readonly catalogo: Funcion[];
  /** Lo que se le cuenta al miembro de lo que puede hacer (vacío si no hay nada). */
  readonly texto: string;
  /** Lo que el motor aplica con lo que propuso, o `null` si no propuso ninguna acción de las ofrecidas. */
  readonly aplicar: (salida: SalidaDeDespertar, personaId: string, ahoraMs: number, criterios: Criterios) => ((n: Nucleo) => ReturnType<typeof aceptarPedidoDespierto>) | null;
}

/** Las acciones del motor que se pueden hacer hoy con las cosas que mencionan las novedades de un miembro. */
export function accionesParaEntidades(nucleo: Nucleo, empresaId: string, entidades: readonly { readonly tipo: string; readonly id: string }[], ahoraMs: number, opciones: { readonly avisoSiempre?: boolean } = {}): AccionesOfrecidas {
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
  // Lo que falta para un pedido puede resolverse consiguiendo a alguien: se ofrece publicar un aviso (el puesto lo decide quien publica).
  const catalogo = [
    ...(pedidos.length ? catalogoDelPedido(true) : sinCumplir.length ? catalogoDelPedido(false, `Falta ${sinCumplir[0]!.faltan.join(' y ')}.`) : []),
    ...(sinCumplir.length || opciones.avisoSiempre ? catalogoDelAviso() : []),
    ...(naves.length ? catalogoDeLaNave() : []),
    ...(candidatos.length ? catalogoDelCandidato() : []),
  ];
  const partes = [...pedidos.map((id) => textoDelPedido(nucleo, id)), ...sinCumplir.map((x) => textoDelPedidoSinCumplir(nucleo, x.id, x.faltan)), ...naves.map((n) => textoDeLaNave(nucleo, n.activoId, n.desdeMs)), ...candidatos.map((c) => textoDelCandidato(c))];
  const texto = partes.length
    ? `Con lo que te llegó, hoy se puede actuar así. ${partes.join(' ')} Si es parte de tu trabajo y te parece conveniente, hacelo con una acción. Si dudás de si te toca, o de si tu jefe o jefa lo querría, preguntale con "preguntaAlDueno" antes de actuar.`
    : '';
  return {
    catalogo,
    texto,
    aplicar: (salida, personaId, ahora, criterios) => {
      const a = salida.accion;
      if (!a) return null;
      if (a.funcion === FUNCION_ACEPTAR_PEDIDO) {
        const id = String(a.argumentos['pedidoId'] ?? '');
        return pedidos.includes(id) ? (n) => aceptarPedidoDespierto(n, id, personaId, ahora, criterios) : null;
      }
      if (a.funcion === FUNCION_PUBLICAR_AVISO) {
        const puesto = String(a.argumentos['puesto'] ?? '');
        return sinCumplir.length || opciones.avisoSiempre ? (n) => publicarAvisoDespierto(n, empresaId, personaId, puesto, ahora) : null;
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
