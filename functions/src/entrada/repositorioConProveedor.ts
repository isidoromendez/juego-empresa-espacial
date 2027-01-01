/**
 * Conecta el repositorio del juego con el proveedor de personas (docs/arquitectura-miembros-y-modelos.md, 22.4).
 * Es la única pieza que conoce a los dos módulos.
 * - Las personas se crean en el proveedor: el motor deja pedidos de alta (`altasPendientes`) y hechos (`hechosPendientes`)
 *   en el mundo, y esta pieza los lleva y los saca: al leer (por si quedaron de antes) y después de confirmar. Cada envío
 *   es idempotente. Lo que no se pudo llevar sigue esperando en el mundo.
 * - Al leer el núcleo, de cada persona solo se trae lo que el juego muestra: su nombre, cómo es el trato con su empresa,
 *   en palabras, y de su memoria lo que el juego necesita para avisarle (sus intereses vigentes, con la
 *   versión del conjunto). Rasgos, defectos, relaciones, el resto de la memoria y el historial son del proveedor y el juego no los ve.
 * Limitación conocida: lo que pasa al proveedor ocurre después de confirmar la transacción, no dentro de ella.
 */
import { createHash } from 'node:crypto';
import { MAX_HECHOS_POR_EVOLUCION, type HechoClaro } from '@light-delay/contrato';
import { type AltaPendiente, BASE_SELENE, type HechoPendiente, NOMBRE_PENDIENTE, PUERTO_ESPACIAL, type Persona, nuevaEmpresa } from '@light-delay/motor';
import { MAX_OFERTAS_DE_NAVES, type OfertaDeNave, type OperacionDeActivo, type PerfilDeCliente, type Transferencia } from '@light-delay/contrato';
import { valorDeUnidad } from '@light-delay/activos';
import type { ProveedorDeOrganizaciones } from '../organizaciones/index.js';
import { cobrarIntereses, pagarPrestamo, pedirPrestamo, registrarPrestamoInicial } from '../organizaciones/aplicacion/banco.js';
import { type ProveedorDeActivos, adquirirNave, cargarEnSitio, precioYAlquiler } from '../activos/index.js';
import type { FisicaDeActivo } from '@light-delay/contrato';
import { describirRelacion, interesesDe, versionDeIntereses } from '@light-delay/personas';
import type { CambiosDelMundo, ConsultaMundos, MundoPendiente, RepositorioMundo, TransaccionMundo } from '../juego/puertos/repositorioMundo.js';
import { catalogoCompleto } from '../juego/aplicacion/accionesDelMundo.js';
import type { RepositorioDePersonas } from '../personas/puertos/repositorioDePersonas.js';

interface EmpresaDeDatos {
  id: string;
  nombre: string;
  rubro: string;
  duenoUid: string | null;
  finanzas: { caja: number; alquileres?: { id: string; mensual: number }[] } & Record<string, unknown>;
}
interface Datos {
  clientesPropuestos?: unknown;
  empresas?: Record<string, EmpresaDeDatos>;
  activos?: Record<string, { id: string; unidadId?: string; fisica?: FisicaDeActivo } & Record<string, unknown>>;
  transferenciasPendientes?: readonly Transferencia[];
  operacionesDeActivosPendientes?: readonly OperacionDeActivo[];
  tasaDeImpuesto?: number;
  personas?: Record<string, Persona>;
  hechosPendientes?: readonly HechoPendiente[];
  altasPendientes?: readonly AltaPendiente[];
}
type Guardado = { version: number; nucleo: { mundo: Datos; azar?: { semilla: number } } };

/** Lo único que esta pieza le pide al proveedor para llevar lo pendiente: las operaciones `alta` y `evolucionar` del contrato. */
export interface Evolucionador {
  alta(entrada: unknown): Promise<void>;
  evolucionar(entrada: unknown): Promise<void>;
}

export class RepositorioConProveedor implements RepositorioMundo, ConsultaMundos {
  constructor(
    private readonly base: RepositorioMundo & Partial<ConsultaMundos>,
    private readonly personas: RepositorioDePersonas,
    private readonly ahora: () => number,
    private readonly evolucionador?: Evolucionador,
    private readonly organizaciones?: ProveedorDeOrganizaciones,
    private readonly activosDelMundo?: ProveedorDeActivos,
  ) {}

  mundosConEventosVencidos(ahoraMs: number): Promise<readonly MundoPendiente[]> {
    if (!this.base.mundosConEventosVencidos) throw new Error('El repositorio base no consulta mundos.');
    return this.base.mundosConEventosVencidos(ahoraMs);
  }

  todosLosMundos(): Promise<readonly { readonly mundoId: string; readonly ultimaAperturaMs: number }[]> {
    if (!this.base.todosLosMundos) throw new Error('El repositorio base no consulta mundos.');
    return this.base.todosLosMundos();
  }

  mundosConEventosSinEnrutar(): Promise<readonly string[]> {
    if (!this.base.mundosConEventosSinEnrutar) throw new Error('El repositorio base no consulta mundos.');
    return this.base.mundosConEventosSinEnrutar();
  }

  async transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    let final: Datos | undefined;
    let semilla = 0;
    const resultado = await this.base.transaccion(mundoId, async (tx) => {
      final = undefined;
      const envuelta: TransaccionMundo = {
        leerMensajesRecientes: (r, l) => tx.leerMensajesRecientes(r, l),
        leerComando: (i) => tx.leerComando(i),
        leerNucleo: async () => {
          const leido = await tx.leerNucleo();
          if (!leido) return leido;
          return { ...leido, guardado: await this.componer(mundoId, leido.guardado as Guardado) };
        },
        guardar: (c: CambiosDelMundo) => {
          const n = c.nucleo.nucleo as unknown as { mundo: Datos; azar?: { semilla: number } };
          final = n.mundo;
          semilla = n.azar?.semilla ?? 0;
          return tx.guardar(c);
        },
      };
      return fn(envuelta);
    });
    if (final) {
      await this.llevarAltas(mundoId, final.altasPendientes ?? [], semilla).catch(() => undefined); // si falla, siguen esperando en el mundo
      await this.llevarHechos(mundoId, final.hechosPendientes ?? []).catch(() => undefined);
      await this.sincronizarDinero(mundoId, semilla, final).catch(() => undefined);
      await this.sincronizarActivos(mundoId, semilla, final, this.ahora()).catch(() => undefined);
    }
    return resultado;
  }

  private async componer(mundoId: string, g: Guardado): Promise<Guardado> {
    const mundo = g.nucleo?.mundo;
    if (!mundo?.personas) return g;
    // La plata: se llevan las transferencias que esperan y la caja de cada empresa pasa a ser la del proveedor (la verdad).
    const dinero0 = await this.sincronizarDinero(mundoId, g.nucleo.azar?.semilla ?? 0, mundo).catch(() => undefined);
    const activos = await this.sincronizarActivos(mundoId, g.nucleo.azar?.semilla ?? 0, mundo, this.ahora()).catch(() => undefined);
    // Una carga de combustible paga con plata: si hubo operaciones de activos, las cajas se vuelven a leer para que vengan al día.
    const dinero = dinero0 && this.organizaciones && mundo.operacionesDeActivosPendientes?.length ? { ...dinero0, cajas: { ...(await this.organizaciones.cajas(mundoId)) } } : dinero0;
    // Lo que quedó esperando se lleva ahora; lo que no se pudo llevar sigue esperando.
    // Directorio: toda organización simulada existe en el mundo con su miembro de contacto, una persona completa que el proveedor de personas crea.
    const contactos = this.organizaciones ? await this.contactosFaltantes(mundoId, mundo).catch(() => undefined) : undefined;
    const perfiles = this.organizaciones ? await this.perfilesDeClientes(mundoId).catch(() => undefined) : undefined;
    const altasDelMundo = [...(mundo.altasPendientes ?? []), ...(contactos?.altas ?? [])];
    const altasSinLlevar = await this.llevarAltas(mundoId, altasDelMundo, g.nucleo.azar?.semilla).catch(() => altasDelMundo);
    const hechosSinLlevar = await this.llevarHechos(mundoId, mundo.hechosPendientes ?? []).catch(() => mundo.hechosPendientes ?? []);
    const personas: Record<string, Persona> = { ...mundo.personas, ...(contactos?.personas ?? {}) };
    for (const id of Object.keys(personas)) {
      const f = await this.personas.leer(mundoId, id);
      if (!f) continue;
      const actual = personas[id]!;
      const relacion = actual.empresaId ? f.relaciones[actual.empresaId] : undefined;
      const intereses = interesesDe(f.memoria, this.ahora());
      const sinLoTraido = Object.fromEntries(Object.entries(actual).filter(([k]) => k !== 'intereses' && k !== 'versionDeIntereses')) as unknown as Persona;
      personas[id] = {
        ...sinLoTraido,
        nombre: f.nombre,
        // Lo que el candidato pidió al presentarse lo decidió él: el motor solo lo muestra y, si lo contratan, lo cobra.
        ...(actual.candidatura && f.pretension !== undefined ? { candidatura: { ...actual.candidatura, sueldoPedido: f.pretension } } : {}),
        trato: relacion ? [...describirRelacion(relacion)] : [],
        ...(intereses.length ? { intereses, versionDeIntereses: versionDeIntereses(intereses) } : {}),
      };
    }
    const resto = Object.fromEntries(Object.entries(mundo).filter(([k]) => k !== 'hechosPendientes' && k !== 'altasPendientes' && k !== 'transferenciasPendientes' && k !== 'operacionesDeActivosPendientes'));
    const conCajas = dinero?.cajas
      ? Object.fromEntries(Object.entries(mundo.empresas ?? {}).map(([id, e]) => [id, dinero.cajas[id] === undefined ? e : { ...e, finanzas: { ...e.finanzas, caja: dinero.cajas[id]! } }]))
      : mundo.empresas;
    // Los alquileres vigentes (acuerdos) se cobran mes a mes: se componen en las finanzas de la empresa.
    const conContactos = contactos && conCajas ? { ...contactos.empresas, ...conCajas } : conCajas;
    const empresas = conContactos && activos ? Object.fromEntries(Object.entries(conContactos).map(([id, e]) => [id, activos.alquileres[id]?.length ? { ...e, finanzas: { ...e.finanzas, alquileres: [...(e.finanzas.alquileres ?? []).filter((x) => !activos.alquileres[id]!.some((y) => y.id === x.id)), ...activos.alquileres[id]!] } } : e])) : conContactos;
    const prestamos = this.organizaciones ? (await this.organizaciones.acuerdos(mundoId).catch(() => [])).filter((a) => a.tipo === 'prestamo' && a.estado === 'vigente').map((a) => ({ id: a.id, empresaId: a.empresaId, capital: a.monto, tasaMensual: a.tasaMensual ?? 0, mesesAtrasados: a.mesesAtrasados ?? 0 })) : undefined;
    const pendientesDeDinero = dinero ? dinero.sinLlevar : (mundo.transferenciasPendientes ?? []);
    return {
      ...g,
      nucleo: {
        ...g.nucleo,
        mundo: {
          ...resto,
          ...(empresas ? { empresas } : {}),
          ...(activos ? { activos: activos.activos, ofertasDeNaves: activos.ofertas } : {}),
          ...(dinero ? { tasaDeImpuesto: dinero.tasa } : {}),
          ...(prestamos ? { prestamos } : {}),
          ...(perfiles ? { perfilesDeClientes: perfiles } : {}),
          ...(hechosSinLlevar.length ? { hechosPendientes: hechosSinLlevar } : {}),
          ...(altasSinLlevar.length ? { altasPendientes: altasSinLlevar } : {}),
          ...(pendientesDeDinero.length ? { transferenciasPendientes: pendientesDeDinero } : {}),
          ...(activos?.sinLlevar.length ? { operacionesDeActivosPendientes: activos.sinLlevar } : !activos ? (mundo.operacionesDeActivosPendientes ? { operacionesDeActivosPendientes: mundo.operacionesDeActivosPendientes } : {}) : {}),
          personas,
        },
      },
    };
  }

  /** Lo que consume y produce cada cliente, tal como lo tiene su organización. */
  private async perfilesDeClientes(mundoId: string): Promise<Record<string, PerfilDeCliente>> {
    return Object.fromEntries((await this.organizaciones!.todas(mundoId)).flatMap((o) => (o.comercio ? [[o.id, { ...o.comercio, sitio: o.cuerpo === 'luna' ? 'luna' : 'tierra' } as const]] : [])));
  }

  /**
   * Las organizaciones simuladas que todavía no tienen su lugar en el mundo del motor: una empresa sin dueño y su miembro de contacto.
   */
  private async contactosFaltantes(mundoId: string, mundo: Datos): Promise<{ empresas: Record<string, EmpresaDeDatos>; personas: Record<string, Persona>; altas: AltaPendiente[] }> {
    const orgs = await this.organizaciones!.todas(mundoId);
    const empresas: Record<string, EmpresaDeDatos> = {};
    const personas: Record<string, Persona> = {};
    const altas: AltaPendiente[] = [];
    const existentes = mundo.personas ?? {};
    for (const o of orgs) {
      if (o.duenoUid) continue;
      const empresaId = o.id;
      if (!mundo.empresas?.[empresaId]) empresas[empresaId] = nuevaEmpresa(empresaId, o.nombre, o.rubro, null) as unknown as EmpresaDeDatos;
      if (Object.values(existentes).some((p) => p.empresaId === empresaId)) continue;
      const personaId = `p-contacto-${o.id}`;
      if (existentes[personaId]) continue;
      const nacida = await this.personas.leer(mundoId, personaId); // si ya nació, solo falta ponerla en el mundo
      personas[personaId] = { id: personaId, nombre: NOMBRE_PENDIENTE, puesto: 'Contacto', empresaId, ubicacion: o.cuerpo === 'luna' ? BASE_SELENE : PUERTO_ESPACIAL };
      if (!nacida) altas.push({ personaId, perfil: { puesto: 'Contacto', empresa: o.nombre, rubro: o.rubro, lugar: o.cuerpo === 'luna' ? 'la Luna' : 'la Tierra' }, trataCon: empresaId });
    }
    return { empresas, personas, altas };
  }

  /** Garantiza que existan los activos del mundo y le pone a cada activo del motor su foto física (la verdad está en el proveedor). */
  private async sincronizarActivos(mundoId: string, semilla: number, mundo: Datos, ahoraMs: number): Promise<{ activos: NonNullable<Datos['activos']>; sinLlevar: readonly OperacionDeActivo[]; ofertas: readonly OfertaDeNave[]; alquileres: Readonly<Record<string, readonly { id: string; mensual: number }[]>> } | undefined> {
    const prov = this.activosDelMundo;
    const orgs = this.organizaciones;
    if (!prov || !orgs) return undefined;
    // La nave inicial solo existe en los mundos que arrancan con una (las pruebas): en el producto la empresa nace sin nave.
    const jugadores = Object.values(mundo.empresas ?? {}).filter((e) => e.duenoUid !== null && mundo.activos?.['a-nave']?.empresaId === e.id).map((e) => e.id);
    await prov.asegurarMundo(mundoId, semilla, (await orgs.todas(mundoId)).map((o) => ({ id: o.id, funcion: o.funcion, cuerpo: o.cuerpo })), jugadores, ahoraMs);
    // Imprevistos naturales (tormenta solar, falla de componente, escasez): por probabilidad diaria con la semilla del mundo, idempotentes.
    const duenos = new Set(Object.values(mundo.empresas ?? {}).filter((e) => e.duenoUid !== null).map((e) => e.id));
    const enViaje = new Set(Object.values(mundo.activos ?? {}).filter((x) => x.estado === 'en-viaje' && x.unidadId).map((x) => String(x.unidadId)));
    const seriesDe = await prov.series(mundoId);
    const navesDeJugador = new Map((await prov.unidades(mundoId)).filter((u) => (duenos.has(u.duenoId) || duenos.has(u.usuarioId ?? '')) && seriesDe.find((x) => x.id === u.serieId)?.capacidades.includes('propulsion')).map((u) => [u.id, enViaje.has(u.id)] as const));
    await prov.imprevistosNaturales(mundoId, semilla, ahoraMs, navesDeJugador).catch(() => undefined);
    // Lo que el motor dejó pendiente (quemados y cargas): se lleva ahora; lo que falló por algo transitorio sigue esperando.
    const sinLlevar: OperacionDeActivo[] = [];
    const pendientes = mundo.operacionesDeActivosPendientes ?? [];
    if (pendientes.length) {
      const todas = await orgs.todas(mundoId);
      const tasa = await orgs.tasaDeImpuesto(mundoId);
      for (const op of pendientes) {
        try {
          if (op.tipo === 'quemar') await prov.quemar(mundoId, op.unidadId, op.id, op.kg);
          else if (op.tipo === 'usar') await prov.usarUnidad(mundoId, op.unidadId, op.id, op.enMs, semilla);
          else if (op.tipo === 'cargar-repuestos') await prov.cargarRepuestos(mundoId, op.unidadId, op.id, op.kg);
          else if (op.tipo === 'reparar') await prov.reparar(mundoId, op.unidadId, op.id, op.averiaId, op.repuestosKg, op.enMs);
          else if (op.tipo === 'pedir-prestamo') await pedirPrestamo(orgs, { mundoId, id: op.id, empresaId: op.empresaId, monto: op.monto, tasaMensual: op.tasaMensual, clausulas: op.clausulas, gastoMensual: op.gastoMensual, enMs: op.enMs });
          else if (op.tipo === 'pagar-prestamo') await pagarPrestamo(orgs, { mundoId, id: op.id, empresaId: op.empresaId, acuerdoId: op.acuerdoId, monto: op.monto, enMs: op.enMs });
          else if (op.tipo === 'adquirir') await adquirirNave(prov, (t) => orgs.aplicar(mundoId, t), (a) => orgs.crearAcuerdo(mundoId, a), { mundoId, id: op.id, unidadId: op.unidadId, empresaId: op.empresaId, modo: op.modo, clausulas: op.clausulas, enMs: op.enMs, tasaDeImpuesto: tasa, organizaciones: todas.map((x) => ({ id: x.id, funcion: x.funcion })) });
          else await cargarEnSitio(prov, (t) => orgs.aplicar(mundoId, t), { mundoId, id: op.id, sitio: op.sitio, naveUnidadId: op.unidadId, kg: op.kg, empresaId: op.empresaId, enMs: op.enMs, tasaDeImpuesto: tasa, organizaciones: todas.map((x) => ({ id: x.id, funcion: x.funcion, cuerpo: x.cuerpo, caja: x.caja })) });
        } catch {
          sinLlevar.push(op);
        }
      }
    }
    const activos = mundo.activos;
    if (!activos) return undefined;
    const salida: NonNullable<Datos['activos']> = {};
    for (const [id, a] of Object.entries(activos)) {
      const fisica = a.unidadId ? await prov.fisicaDe(mundoId, a.unidadId) : undefined;
      salida[id] = fisica ? { ...a, fisica } : a;
    }
    // Las naves que la empresa consiguió (compradas o alquiladas) pasan a su flota; las que se ofrecen se componen como ofertas.
    const orgsTodas = await orgs.todas(mundoId);
    const series = await prov.series(mundoId);
    const unidades = await prov.unidades(mundoId);
    const empresasDeJugador = new Set(Object.values(mundo.empresas ?? {}).filter((e) => e.duenoUid !== null).map((e) => e.id));
    const conocidas = new Set(Object.values(salida).flatMap((a) => (a.unidadId ? [a.unidadId] : [])));
    for (const u of unidades) {
      const empresaId = empresasDeJugador.has(u.usuarioId ?? '') ? u.usuarioId : empresasDeJugador.has(u.duenoId) ? u.duenoId : undefined;
      const serie = series.find((s) => s.id === u.serieId);
      if (!empresaId || !serie || conocidas.has(u.id) || !serie.capacidades.includes('propulsion')) continue;
      const fisica = await prov.fisicaDe(mundoId, u.id);
      salida[`a-${u.id}`] = { id: `a-${u.id}`, empresaId, matricula: u.id.toUpperCase(), modelo: serie.nombre, unidadId: u.id, estado: 'en-tierra', ubicacion: PUERTO_ESPACIAL, trayectoria: null, ...(fisica ? { fisica } : {}) };
    }
    const ofertas: OfertaDeNave[] = unidades
      .flatMap((u) => {
        const serie = series.find((s) => s.id === u.serieId);
        const vendedor = orgsTodas.find((o) => o.id === u.duenoId);
        if (!serie || !vendedor || u.usuarioId || !serie.capacidades.includes('propulsion') || (vendedor.funcion !== 'astillero' && vendedor.funcion !== 'arrendador')) return [];
        const precio = valorDeUnidad(serie, u);
        return [{ unidadId: u.id, serie: serie.nombre, vendedorId: vendedor.id, vendedor: vendedor.nombre, usada: u.condicion < 1, condicion: u.condicion, precio, ...(vendedor.funcion === 'arrendador' ? { alquilerMensual: precioYAlquiler(precio).alquilerMensual } : {}), masaSecaKg: serie.masaSecaKg, ispS: serie.ispS, tanqueKg: serie.tanqueKg, bodegaKg: serie.bodegaKg, aterrizar: serie.capacidades.includes('aterrizar') }];
      })
      .sort((a, b) => a.precio - b.precio)
      .slice(0, MAX_OFERTAS_DE_NAVES);
    const alquileres: Record<string, { id: string; mensual: number }[]> = {};
    for (const a of await orgs.acuerdos(mundoId)) {
      if (a.tipo !== 'alquiler-de-activo' || a.estado !== 'vigente' || !a.unidadId) continue;
      (alquileres[a.empresaId] ??= []).push({ id: `a-${a.unidadId}`, mensual: a.mensual ?? 0 });
    }
    return { activos: salida, sinLlevar, ofertas, alquileres };
  }

  /**
   * Garantiza que el mundo económico exista, lleva las transferencias pendientes al proveedor (cada una idempotente) y
   * devuelve las cajas verdaderas. Las rechazadas (no había con qué pagar) se descartan; las que fallaron por algo
   * transitorio siguen esperando en el mundo. Sin proveedor de organizaciones no hace nada.
   */
  private async sincronizarDinero(mundoId: string, semilla: number, mundo: Datos): Promise<{ cajas: Record<string, number>; tasa: number; sinLlevar: readonly Transferencia[] } | undefined> {
    const org = this.organizaciones;
    if (!org) return undefined;
    const jugadores = Object.values(mundo.empresas ?? {}).filter((e) => e.duenoUid !== null);
    await org.asegurarMundo(mundoId, semilla, jugadores.map((e) => ({ id: e.id, nombre: e.nombre, rubro: e.rubro, duenoUid: e.duenoUid as string, cultura: 'Una empresa nueva: su cultura la va marcando su dueño.' })), mundo.clientesPropuestos);
    for (const e of jugadores) await registrarPrestamoInicial(org, mundoId, e.id, this.ahora());
    await cobrarIntereses(org, mundoId, this.ahora());
    const sinLlevar: Transferencia[] = [];
    for (const t of mundo.transferenciasPendientes ?? []) {
      if ((await org.aplicar(mundoId, t)) === 'incompleta') sinLlevar.push(t);
    }
    return { cajas: { ...(await org.cajas(mundoId)) }, tasa: await org.tasaDeImpuesto(mundoId), sinLlevar };
  }

  /** Da de alta en el proveedor a las personas pedidas. Devuelve las que no se pudieron dar de alta. */
  private async llevarAltas(mundoId: string, pendientes: readonly AltaPendiente[], semilla?: number): Promise<readonly AltaPendiente[]> {
    if (!this.evolucionador || pendientes.length === 0) return pendientes;
    const sinLlevar: AltaPendiente[] = [];
    for (const a of pendientes) {
      try {
        await this.evolucionador.alta({
          identidad: { clienteId: 'light-delay', mundoId },
          personaId: a.personaId,
          ...(a.nombre ? { nombre: a.nombre } : {}),
          ...(a.perfil ? { perfil: { puesto: a.perfil.puesto, empresa: a.perfil.empresa, rubro: a.perfil.rubro, ...(a.perfil.lugar ? { lugar: a.perfil.lugar } : {}), ...(a.perfil.mercado ? { mercado: a.perfil.mercado } : {}) } } : {}),
          ...(a.rasgos ? { rasgos: a.rasgos } : {}),
          ...(a.defectos ? { defectos: [...a.defectos] } : {}),
          ...(a.trataCon ? { trataCon: a.trataCon } : {}),
          ...(a.area ? { areas: [a.area] } : {}),
          ...(a.rol ? { rol: a.rol, funciones: catalogoCompleto().map((f) => ({ nombre: f.nombre, descripcion: f.descripcion })) } : {}),
          ...(semilla !== undefined ? { semilla } : {}),
          ahoraMs: this.ahora(),
        });
      } catch {
        sinLlevar.push(a);
      }
    }
    return sinLlevar;
  }

  /** Lleva los hechos al historial de cada persona. Devuelve los que no se pudieron llevar (la persona todavía no existe o el proveedor falló). */
  private async llevarHechos(mundoId: string, pendientes: readonly HechoPendiente[]): Promise<readonly HechoPendiente[]> {
    if (!this.evolucionador || pendientes.length === 0) return pendientes;
    const sinLlevar: HechoPendiente[] = [];
    const porPersona = new Map<string, HechoPendiente[]>();
    for (const h of pendientes) porPersona.set(h.personaId, [...(porPersona.get(h.personaId) ?? []), h]);
    for (const [personaId, hechos] of porPersona) {
      try {
        for (let i = 0; i < hechos.length; i += MAX_HECHOS_POR_EVOLUCION) {
          const lote = hechos.slice(i, i + MAX_HECHOS_POR_EVOLUCION);
          const hechosClaros: HechoClaro[] = lote.map((h) => ({ enMs: h.enMs, clase: h.clase, area: h.area, ...(h.sujeto ? { sujeto: h.sujeto } : {}) }));
          const clave = `h-${createHash('sha256').update(JSON.stringify([personaId, hechosClaros])).digest('hex').slice(0, 40)}`;
          await this.evolucionador.evolucionar({ identidad: { clienteId: 'light-delay', mundoId }, personaId, idempotencia: clave, ahoraMs: this.ahora(), hechos: [], hechosClaros });
        }
      } catch {
        sinLlevar.push(...hechos);
      }
    }
    return sinLlevar;
  }
}
