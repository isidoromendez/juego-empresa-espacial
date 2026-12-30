/**
 * Consultas para administradores (idea 10). Se llama desde la función `administracion`. Todo es de solo lectura salvo eliminar un mundo.
 * Quien consulta tiene que ser un administrador: su uid está en la lista que se carga a mano (con cualquier forma de ingreso; el uid no se falsifica).
 * Cada consulta queda registrada (también las que se niegan). Eliminar un mundo exige escribir su id como confirmación.
 */
import { ConsultaAdmin, type MiembroAdmin, type RespuestaAdmin, type SeccionAdmin } from '@light-delay/modelo';
import { MAX_MUNDOS_EN_LA_LISTA, ORGANIZACION_CLIENTE_DE } from '@light-delay/contrato';
import { despertadoresDe, gerenteDe, idDeCanal, migrar, pedidosDe, type Nucleo } from '@light-delay/motor';
import type { BandejaDeEventos } from '../puertos/bandejaDeEventos.js';
import type { FichasParaAdministracion, PuertoDeAdministracion } from '../puertos/administracion.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { ErrorDeComando } from './ejecutarComando.js';

const MAX_MIEMBROS_CON_ENTRADAS = 200;

/** Quién llama, según lo que dice su token de Firebase Auth. */
export interface QuienConsulta {
  readonly uid: string | undefined;
  /** Solo para el registro de lo consultado; no decide nada. */
  readonly email: string | undefined;
}

export interface DependenciasDeAdministracion {
  readonly reloj: { ahora(): Date };
  readonly repositorio: RepositorioMundo;
  readonly administracion: PuertoDeAdministracion;
  readonly bandeja?: Pick<BandejaDeEventos, 'miembrosConEntradasSinVer' | 'entradasDe' | 'motivosSinDespertar'>;
  readonly fichas?: FichasParaAdministracion;
  /** Aplica una perilla de la economía (gasto público, consumo final, tasa del banco) y cuenta qué pasó. */
  readonly perilla?: (mundoId: string, perilla: Extract<ConsultaAdmin, { tipo: 'perilla' }>['perilla'], enMs: number, accionId: string) => Promise<string>;
  /** Secciones extra del mundo (tablero económico), calculadas por quien conoce a los proveedores. */
  readonly tablero?: (mundoId: string, personaIds: readonly string[]) => Promise<readonly SeccionAdmin[]>;
  /** Las cajas verdaderas (las del proveedor de organizaciones), por id: el núcleo guardado puede traerlas viejas hasta que alguien lee el mundo. */
  /** Mail de cada dueño, por uid (el mundo es `m-{uid}`): lo sabe Firebase Auth, no el juego. */
  readonly correos?: (uids: readonly string[]) => Promise<Readonly<Record<string, string>>>;
  readonly cajas?: (mundoId: string) => Promise<Readonly<Record<string, number>>>;
  /** Lo que se sabe del dueño del mundo y de su IA (proveedor, modelo, estado y gasto de hoy; nunca la clave), ya armado en filas. Lo sabe `entrada`. */
  readonly iaDelDueno?: (uid: string, dia: string) => Promise<readonly { etiqueta?: string; valor: string }[]>;
}

const ZONA = 'America/Argentina/Buenos_Aires';
export const horaDeAdmin = (ms: number): string => new Date(ms).toLocaleString('es-AR', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });
const json = (v: unknown): string => JSON.stringify(v, null, 2) ?? 'undefined';
const MAX_ENTRADAS_DE_BANDEJA = 30;
const MAX_MENSAJES_DE_CHARLA = 30;
const MAX_EVENTOS_DE_AGENDA = 20;

export async function consultarAdministracion(deps: DependenciasDeAdministracion, quien: QuienConsulta, pedido: unknown): Promise<RespuestaAdmin> {
  if (!quien.uid) throw new ErrorDeComando('no-autenticado', 'Tenés que ingresar.');
  const email = (quien.email ?? '').trim().toLowerCase();
  const enMs = deps.reloj.ahora().getTime();
  const parseado = ConsultaAdmin.safeParse(pedido);
  const permitida = await deps.administracion.esAdministrador(quien.uid);
  await deps.administracion.registrar({ enMs, email: email || '(sin mail)', uid: quien.uid, consulta: parseado.success ? parseado.data : '(consulta inválida)', permitida }).catch(() => undefined);
  if (!permitida) throw new ErrorDeComando('no-permitido', 'Esta cuenta no es de administración.');
  if (!parseado.success) throw new ErrorDeComando('pedido-invalido', 'Consulta inválida.');
  const consulta = parseado.data;
  if (consulta.tipo === 'mundos') {
    const lista = await deps.administracion.listarMundos(MAX_MUNDOS_EN_LA_LISTA);
    const uidDe = (mundoId: string): string => (mundoId.startsWith('m-') ? mundoId.slice(2) : '');
    const correos = deps.correos ? await deps.correos(lista.map((m) => uidDe(m.mundoId)).filter((u) => u !== '')).catch(() => ({})) : {};
    return { tipo: 'mundos', mundos: lista.map((m) => { const correo = (correos as Record<string, string>)[uidDe(m.mundoId)]; return correo ? { ...m, correo } : { ...m }; }) };
  }
  if (consulta.tipo === 'eliminar-mundo') {
    if (consulta.confirmacion !== consulta.mundoId) throw new ErrorDeComando('pedido-invalido', 'Para eliminar el mundo hay que escribir su id completo como confirmación.');
    await deps.administracion.eliminarMundo(consulta.mundoId);
    await deps.fichas?.eliminarMundo(consulta.mundoId);
    return { tipo: 'mundo-eliminado', mundoId: consulta.mundoId };
  }
  if (consulta.tipo === 'perilla') {
    if (!deps.perilla) throw new ErrorDeComando('pedido-invalido', 'Las perillas no están disponibles.');
    if (!(await deps.repositorio.transaccion(consulta.mundoId, (tx) => tx.leerNucleo()))) throw new ErrorDeComando('sin-partida', 'Ese mundo no existe.');
    const resultado = await deps.perilla(consulta.mundoId, consulta.perilla, enMs, `${enMs}-${consulta.perilla.tipo}`);
    return { tipo: 'perilla-aplicada', mundoId: consulta.mundoId, resultado };
  }
  const guardado = await deps.repositorio.transaccion(consulta.mundoId, (tx) => tx.leerNucleo());
  if (!guardado) throw new ErrorDeComando('sin-partida', 'Ese mundo no existe.');
  const nucleo = migrar(guardado.guardado);
  if (consulta.tipo === 'detalle') {
    const conEntradas = [...(await (deps.bandeja?.miembrosConEntradasSinVer(consulta.mundoId, MAX_MIEMBROS_CON_ENTRADAS) ?? Promise.resolve([])).catch(() => []))];
    const motivos = (await deps.bandeja?.motivosSinDespertar(consulta.mundoId, MAX_MIEMBROS_CON_ENTRADAS).catch(() => ({}))) ?? {};
    const uid = consulta.mundoId.startsWith('m-') ? consulta.mundoId.slice(2) : '';
    const ia = uid && deps.iaDelDueno ? await deps.iaDelDueno(uid, new Date(enMs).toISOString().slice(0, 10)).catch((e: unknown) => [{ valor: `No se pudo leer: ${e instanceof Error ? e.message : String(e)}` }]) : [{ valor: 'No disponible.' }];
    return { tipo: 'detalle', mundoId: consulta.mundoId, secciones: [...seccionDeDetalle(nucleo, enMs, conEntradas, motivos), { titulo: 'Dueño e IA', filas: [...ia] }] };
  }
  if (consulta.tipo === 'mundo') {
    const conEntradas = new Set(await (deps.bandeja?.miembrosConEntradasSinVer(consulta.mundoId, MAX_MIEMBROS_CON_ENTRADAS) ?? Promise.resolve([])).catch(() => []));
    const motivos = (await deps.bandeja?.motivosSinDespertar(consulta.mundoId, MAX_MIEMBROS_CON_ENTRADAS).catch(() => ({}))) ?? {};
    return { tipo: 'mundo', mundoId: consulta.mundoId, ahoraMs: enMs, avanzadoHastaMs: nucleo.avanzadoHasta, secciones: [...seccionesDelMundo(nucleo, await deps.cajas?.(consulta.mundoId).catch(() => undefined)), ...((await deps.tablero?.(consulta.mundoId, Object.keys(nucleo.mundo.personas)).catch(() => undefined)) ?? [])], miembros: [...miembrosDe(nucleo, conEntradas, motivos)] };
  }
  const persona = nucleo.mundo.personas[consulta.personaId];
  if (!persona) throw new ErrorDeComando('sin-partida', 'Ese miembro no existe en el mundo.');
  const secciones: SeccionAdmin[] = [...seccionesDeBase(nucleo, consulta.personaId)];
  const delProveedor = await deps.fichas?.secciones(consulta.mundoId, consulta.personaId, enMs).catch(() => undefined);
  if (delProveedor) secciones.push(...delProveedor);
  else secciones.push({ titulo: 'Ficha del proveedor', filas: [{ valor: 'No hay ficha en el proveedor de personas para este miembro.' }] });
  const entradas = await (deps.bandeja?.entradasDe(consulta.mundoId, consulta.personaId, 0, 5_000) ?? Promise.resolve([])).catch(() => []);
  const ultimas = entradas.slice(-MAX_ENTRADAS_DE_BANDEJA).reverse();
  secciones.push({
    titulo: `Bandeja de eventos (últimas ${ultimas.length} de ${entradas.length})`,
    filas: ultimas.length
      ? ultimas.map((e) => ({ etiqueta: `${horaDeAdmin(e.enMs)} · ${e.tipo} · ${e.via}`, valor: `${e.texto} (motivo: ${e.motivo})` }))
      : [{ valor: 'Sin entradas.' }],
  });
  const mensajes = await deps.administracion.mensajesDelCanal(consulta.mundoId, idDeCanal(consulta.personaId), MAX_MENSAJES_DE_CHARLA).catch(() => []);
  secciones.push({
    titulo: `Charla con el jefe (últimos ${mensajes.length})`,
    filas: mensajes.length ? [...mensajes].reverse().map((m) => ({ etiqueta: `${horaDeAdmin(m.txMs)} · ${m.de}${m.rxMs ? ` · llega ${horaDeAdmin(m.rxMs)}` : ''}`, valor: m.texto })) : [{ valor: 'Sin mensajes.' }],
  });
  secciones.push({
    titulo: 'Datos crudos (JSON)',
    filas: [
      { etiqueta: 'Persona en el núcleo del mundo', valor: json(persona) },
      { etiqueta: 'Despertador vencido (mundo.despertadores)', valor: json(nucleo.mundo.despertadores?.[consulta.personaId] ?? null) },
      { etiqueta: 'Despertadores a futuro (agenda)', valor: json(despertadoresDe(nucleo, consulta.personaId)) },
      { etiqueta: `Entradas de bandeja (${entradas.length}, las últimas ${ultimas.length})`, valor: json(ultimas) },
    ],
  });
  return { tipo: 'miembro', mundoId: consulta.mundoId, personaId: consulta.personaId, nombre: persona.nombre, secciones };
}

/** Datos de base de la persona según el mundo: lo que es de la empresa y del entorno (el puesto, el sueldo y la ubicación no los guarda el proveedor). */
function seccionesDeBase(nucleo: Nucleo, personaId: string): readonly SeccionAdmin[] {
  const p = nucleo.mundo.personas[personaId]!;
  const empresa = p.empresaId ? nucleo.mundo.empresas[p.empresaId] : undefined;
  const sueldo = empresa?.finanzas.sueldos.find((s) => s.id === personaId);
  const filas = [
    { etiqueta: 'Nombre', valor: p.nombre },
    { etiqueta: 'Id', valor: p.id },
    { etiqueta: 'Puesto', valor: p.puesto },
    { etiqueta: 'Empresa', valor: empresa ? `${empresa.nombre} (${empresa.id})` : p.empresaId ?? 'ninguna (candidato o independiente)' },
    ...(sueldo ? [{ etiqueta: 'Sueldo mensual', valor: `${sueldo.mensual} créditos` }] : []),
    { etiqueta: 'Ubicación', valor: json(p.ubicacion) },
    ...(p.trato?.length ? [{ etiqueta: 'Trato con el dueño (lo que ve el modelo)', valor: p.trato.join('; ') }] : []),
    ...(p.candidatura ? [{ etiqueta: 'Candidatura', valor: json(p.candidatura) }] : []),
    ...(p.intereses?.length ? [{ etiqueta: `Intereses de la bandeja (${p.intereses.length}, versión ${p.versionDeIntereses ?? '-'})`, valor: json(p.intereses) }] : []),
    ...(p.leidoCanalMs ? [{ etiqueta: 'Leyó el canal hasta', valor: horaDeAdmin(p.leidoCanalMs) }] : []),
  ];
  return [{ titulo: 'Datos de base', filas }];
}

/** Resumen del mundo: dónde está el reloj, las empresas, los pedidos, los activos y lo que viene en la agenda. */
export function seccionesDelMundo(nucleo: Nucleo, cajas?: Readonly<Record<string, number>>): readonly SeccionAdmin[] {
  const m = nucleo.mundo;
  const porEstado = (xs: readonly { estado: string }[]): string => {
    const cuenta: Record<string, number> = {};
    for (const x of xs) cuenta[x.estado] = (cuenta[x.estado] ?? 0) + 1;
    return Object.entries(cuenta).map(([k, v]) => `${k}: ${v}`).join(', ') || 'ninguno';
  };
  const agenda = [...nucleo.agenda].sort((a, b) => a.en - b.en);
  return [
    {
      titulo: 'Mundo',
      filas: [
        { etiqueta: 'Avanzado hasta', valor: horaDeAdmin(nucleo.avanzadoHasta) },
        { etiqueta: 'Personas', valor: String(Object.keys(m.personas).length) },
        { etiqueta: 'Eventos en la agenda', valor: String(agenda.length) },
      ],
    },
    {
      titulo: 'Empresas',
      filas: Object.values(m.empresas).map((e) => ({
        etiqueta: `${e.nombre} (${e.id})`,
        valor: `rubro ${e.rubro}; ${e.duenoUid ? 'del jugador' : 'simulada'}; caja ${Math.round(cajas?.[e.id] ?? cajas?.[ORGANIZACION_CLIENTE_DE[e.id] ?? ''] ?? e.finanzas.caja)}; sueldos ${e.finanzas.sueldos.length}; paga el día ${e.finanzas.diaPagoSueldos}`,
      })),
    },
    {
      titulo: 'Pedidos y activos',
      filas: [
        { etiqueta: 'Pedidos', valor: porEstado(Object.values(pedidosDe(m))) },
        { etiqueta: 'Activos', valor: porEstado(Object.values(m.activos)) },
      ],
    },
    {
      titulo: `Próximos eventos de la agenda (${Math.min(agenda.length, MAX_EVENTOS_DE_AGENDA)} de ${agenda.length})`,
      filas: agenda.slice(0, MAX_EVENTOS_DE_AGENDA).map((e) => ({ etiqueta: horaDeAdmin(e.en), valor: e.tipo })),
    },
  ];
}

/** Los miembros de las empresas del mundo (no los candidatos), con lo que tienen pendiente. */
export function miembrosDe(nucleo: Nucleo, conEntradas: ReadonlySet<string>, motivos: Readonly<Record<string, string>> = {}): readonly MiembroAdmin[] {
  return Object.values(nucleo.mundo.personas)
    .filter((p) => p.empresaId && !p.candidatura)
    .map((p) => {
      const vencido = nucleo.mundo.despertadores?.[p.id];
      return {
        id: p.id,
        nombre: p.nombre,
        ...(p.puesto ? { puesto: p.puesto } : {}),
        despertadoresPendientes: despertadoresDe(nucleo, p.id)
          .map((e) => {
            const d = (e.datos ?? {}) as { nota?: string; tambien?: readonly { pedidaMs: number; nota: string }[] };
            return { enMs: e.en, ...(d.nota ? { nota: d.nota } : {}), tambien: [...(d.tambien ?? [])] };
          })
          .sort((a, b) => a.enMs - b.enMs),
        ...(vencido ? { despertadorVencido: { hastaMs: vencido.hastaMs, ...(vencido.nota ? { nota: vencido.nota } : {}) } } : {}),
        entradasSinVer: conEntradas.has(p.id),
        ...(motivos[p.id] ? { sinDespertar: motivos[p.id] } : {}),
      };
    });
}

const MAX_JSON_DE_DETALLE = 20_000;
const recortar = (texto: string): string => (texto.length > MAX_JSON_DE_DETALLE ? `${texto.slice(0, MAX_JSON_DE_DETALLE)}\n… (recortado: ${texto.length} caracteres en total)` : texto);

/**
 * Todo lo que el núcleo guarda del mundo, sin elegir: el reloj y la agenda completa, y un bloque por cada parte del mundo
 * (lo que se sume mañana al mundo aparece solo). Sirve para ver qué lo traba sin tener que pedir los datos aparte.
 */
export /** Quién recibe el despertador diario por defecto en cada empresa con dueño; si nadie, se dice (sin eso, nadie despierta solo a nadie). */
function quienLlevaLaEmpresa(nucleo: Nucleo): string {
  const filas = Object.values(nucleo.mundo.empresas)
    .filter((e) => e.duenoUid !== null)
    .map((e) => {
      const g = gerenteDe(nucleo.mundo, e.id);
      return g ? `${e.nombre}: ${g.nombre} (${g.puesto})` : `${e.nombre}: NADIE (sin despertador diario por defecto)`;
    });
  return filas.join('; ') || 'ninguna empresa con dueño';
}

function seccionDeDetalle(nucleo: Nucleo, ahoraMs: number, conEntradas: readonly string[], motivos: Readonly<Record<string, string>>): readonly SeccionAdmin[] {
  const agenda = [...nucleo.agenda].sort((a, b) => a.en - b.en);
  const porTipo: Record<string, number> = {};
  for (const e of agenda) porTipo[e.tipo] = (porTipo[e.tipo] ?? 0) + 1;
  const proximo = agenda[0];
  const mundo = nucleo.mundo as unknown as Record<string, unknown>;
  const resto = Object.entries(nucleo as unknown as Record<string, unknown>).filter(([k]) => k !== 'mundo' && k !== 'agenda' && k !== 'avanzadoHasta');
  return [
    {
      titulo: 'Reloj y agenda',
      filas: [
        { etiqueta: 'Hora del servidor', valor: horaDeAdmin(ahoraMs) },
        { etiqueta: 'Avanzado hasta', valor: `${horaDeAdmin(nucleo.avanzadoHasta)} (atraso de ${Math.max(0, Math.round((ahoraMs - nucleo.avanzadoHasta) / 60_000))} min)` },
        { etiqueta: 'Próximo evento de la agenda', valor: proximo ? `${horaDeAdmin(proximo.en)} · ${proximo.tipo}${proximo.en < ahoraMs ? ' (YA VENCIDO: el motor debería haberlo procesado)' : ''}` : 'No hay ningún evento en la agenda' },
        { etiqueta: `Eventos en la agenda (${agenda.length})`, valor: Object.entries(porTipo).map(([k, v]) => `${k}: ${v}`).join(', ') || 'ninguno' },
        { etiqueta: 'Quién lleva la empresa (recibe el despertador diario por defecto)', valor: quienLlevaLaEmpresa(nucleo) },
        { etiqueta: 'Agenda completa (JSON)', valor: recortar(json(agenda)) },
      ],
    },
    {
      titulo: 'Bandejas y despertares',
      filas: [
        { etiqueta: 'Miembros con novedades sin ver', valor: conEntradas.length ? conEntradas.join(', ') : 'ninguno' },
        { etiqueta: 'Por qué no se despertó a alguien', valor: Object.keys(motivos).length ? json(motivos) : 'nada anotado' },
        { etiqueta: 'Despertadores vencidos (mundo.despertadores)', valor: json(nucleo.mundo.despertadores ?? {}) },
      ],
    },
    {
      titulo: 'Partes del mundo (JSON)',
      filas: [
        ...Object.entries(mundo).map(([clave, valor]) => ({
          etiqueta: `mundo.${clave}${valor && typeof valor === 'object' ? ` (${Array.isArray(valor) ? valor.length : Object.keys(valor).length})` : ''}`,
          valor: recortar(json(valor)),
        })),
        ...resto.map(([clave, valor]) => ({ etiqueta: `núcleo.${clave}`, valor: recortar(json(valor)) })),
      ],
    },
  ];
}
