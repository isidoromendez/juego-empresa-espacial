/**
 * El proveedor de personas (docs/arquitectura-miembros-y-modelos.md, secciones 18, 19 y 22).
 * Crea, consulta, evoluciona, termina, importa y despierta personas. Todas funcionan igual; no sabe de qué trata
 * el juego: el rol y el catálogo de funciones llegan como datos. La IA propone y este módulo valida (sección 21).
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  AccionPropuesta,
  DIA_MS,
  MAX_LARGO_DE_INTERES,
  EntradaDeConsultar,
  EntradaDeCrear,
  EntradaDeDespertar,
  EntradaDeEvolucionar,
  EntradaDeAlta,
  EntradaDeImportar,
  EntradaDeReflexionDebida,
  EntradaDeReflexionar,
  SalidaDeReflexionar,
  type SalidaDeReflexionar as TSalidaDeReflexionar,
  EntradaDeTerminar,
  GUARDAR_IDEMPOTENCIA_DE_DESPERTARES_DIAS,
  GUARDAR_PERSONA_TERMINADA_DIAS,
  GUARDAR_CANDIDATO_SIN_CONTRATAR_DIAS,
  GUARDAR_REGISTRO_DE_DESPERTARES_DIAS,
  HORA_MS,
  MAX_DESPERTARES_POR_PERSONA_POR_HORA,
  MAX_REINTENTOS_POR_SALIDA_INVALIDA,
  PreguntaAlDueno,
  SalidaDeDespertar,
  type EntradaDeCrear as TEntradaDeCrear,
  type FichaPublica,
  type Identidad,
  type SalidaDeCrear,
} from '@light-delay/contrato';
import { enteroEntre, nuevoAzar } from '@light-delay/comun';
import {
  type FichaDelProveedor,
  type Historial,
  type MemoriaDeMiembro,
  MAX_LARGO_DEL_TEXTO,
  MemoriaInvalida,
  agregarDato,
  altaDeInteres,
  bajaDeInteres,
  interesesDe,
  aplicarReflexion,
  ajustarRelacion,
  anotarHecho,
  HechoInvalido,
  FORMATO_DE_REFLEXION,
  FORMATO_DE_AREA,
  FORMATO_DE_IDENTIDAD,
  FORMATO_DE_IDENTIDAD_CON_SUELDO,
  esquemaDeIdentidad,
  sistemaDeIdentidad,
  usuarioDeIdentidad,
  areaDeLaSalida,
  funcionDeLaSalida,
  funcionesDeLaSalida,
  catalogoDelPuesto,
  sistemaDeArea,
  usuarioDeArea,
  hastaDeReflexion,
  reflexionDebida,
  sistemaDeReflexion,
  usuarioDeReflexion,
  type PropuestaDeReflexion,
  armarContexto,
  depurarSalida,
  describirRasgos,
  describirRelacion,
  fichaPublica,
  generarDefectos,
  generarRasgos,
  historialVacio,
  instruccionesDelSistema,
  memoriaVacia,
  RELACION_INICIAL,
  relacionCon,
  vigentes,
  type Defecto,
  type Rasgos,
} from '@light-delay/personas';
import type { ModeloDeLenguaje } from '../puertos/modeloDeLenguaje.js';
import type { RepositorioDePersonas } from '../puertos/repositorioDePersonas.js';

export class PersonaInexistente extends Error {
  constructor(id: string) {
    super(`No existe la persona ${id} en este mundo.`);
    this.name = 'PersonaInexistente';
  }
}
export class DemasiadosDespertares extends Error {
  constructor() {
    super('La persona ya fue despertada demasiadas veces en la última hora.');
    this.name = 'DemasiadosDespertares';
  }
}
export class PersonaTerminada extends Error {
  constructor(id: string) {
    super(`La persona ${id} ya terminó.`);
    this.name = 'PersonaTerminada';
  }
}

const SalidaDelModelo = z.object({
  mensaje: z.object({ para: z.string().min(1).max(64), texto: z.string().min(1).max(600) }).optional(),
  accion: AccionPropuesta.optional(),
  preguntaAlDueno: PreguntaAlDueno.optional(),
  pideDespertarEnMs: z.number().int().optional(),
  guardarRecuerdo: z.object({ texto: z.string().min(1).max(300) }).optional(),
  guardarCriterio: z.object({ texto: z.string().min(1).max(300), estructura: z.record(z.string(), z.union([z.string().max(60), z.number(), z.boolean()])) }).optional(),
  guardarCostumbre: z.object({ texto: z.string().min(1).max(300), estructura: z.record(z.string(), z.union([z.string().max(60), z.number(), z.boolean()])) }).optional(),
  ajustarRelacion: z.object({ confianza: z.number().optional(), lealtad: z.number().optional(), roces: z.number().optional() }).optional(),
  anotarInteres: z.object({ texto: z.string().min(1).max(MAX_LARGO_DE_INTERES), venceEnDias: z.number().optional() }).optional(),
  bajarInteres: z.object({ id: z.string().min(1).max(64) }).optional(),
});

/** Lo que la persona puede proponer al reflexionar. Los valores los valida el dominio (`aplicarReflexion`). */
const SalidaDeLaReflexion = z.object({
  propuestas: z
    .array(
      z.discriminatedUnion('tipo', [
        z.object({ tipo: z.literal('postura'), estructura: z.preprocess(aplanarEstructura, z.record(z.string().max(40), z.union([z.string().max(40), z.number()]))), texto: z.string().trim().min(1).max(300), vigenciaDias: z.number().optional() }),
        z.object({ tipo: z.literal('ajustar-relacion'), confianza: z.number().optional(), lealtad: z.number().optional(), roces: z.number().optional() }),
        z.object({ tipo: z.literal('caso-no-cubierto'), area: z.string().max(40), disparador: z.string().max(40), cambio: z.string().max(40) }),
      ]),
    )
    .max(3)
    .default([]),
});

/** Si el modelo anida las condiciones y acciones de una postura, se aplanan con punto. */
export function aplanarEstructura(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const plano: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (x && typeof x === 'object' && !Array.isArray(x)) for (const [k2, y] of Object.entries(x as Record<string, unknown>)) plano[`${k}.${k2}`] = y;
    else plano[k] = x;
  }
  return plano;
}

const LIMITE_TOKENS_DE_SALIDA = 700;

/** Da de alta los intereses de área que trae el puesto. Si alguno no cumple los topes, se ignora: el alta no se frena por eso. */
function conAreas(memoria: MemoriaDeMiembro, areas: readonly string[] | undefined, ahoraMs: number): MemoriaDeMiembro {
  let m = memoria;
  (areas ?? []).forEach((texto, i) => {
    try {
      m = altaDeInteres(m, { id: `i-area-${i}`, clase: 'area', texto }, ahoraMs);
    } catch (err) {
      if (!(err instanceof MemoriaInvalida)) throw err;
    }
  });
  return m;
}

export interface DependenciasDelProveedor {
  readonly repo: RepositorioDePersonas;
  readonly modelo: ModeloDeLenguaje;
  readonly nuevoId: () => string;
  readonly ahora: () => number;
}

/** Cada partida tiene su semilla: si el mundo se borra y se vuelve a crear con el mismo id, los sorteos de las personas no se repiten. */
const sal = (e: { readonly semilla?: number | undefined }): string => (e.semilla === undefined ? '' : `/${e.semilla}`);
const semillaDe = (texto: string): number => createHash('sha256').update(texto).digest().readUInt32BE(0);

export class ProveedorDePersonas {
  constructor(private readonly d: DependenciasDelProveedor) {}

  /** Repetir la misma llamada (misma clave) devuelve lo mismo sin repetir el trabajo. */
  private async unaVez<T>(id: Identidad, clave: string, trabajo: () => Promise<T>): Promise<T> {
    const previa = await this.d.repo.leerRespuesta(id.mundoId, clave);
    if (previa !== undefined) return previa as T;
    const r = await trabajo();
    await this.d.repo.guardarRespuesta(id.mundoId, clave, r, this.d.ahora());
    return r;
  }

  private async fichaActiva(id: Identidad, personaId: string): Promise<FichaDelProveedor> {
    const f = await this.d.repo.leer(id.mundoId, personaId);
    if (!f) throw new PersonaInexistente(personaId);
    if (f.estado === 'terminada') throw new PersonaTerminada(personaId);
    return f;
  }

  async crear(entrada: TEntradaDeCrear): Promise<SalidaDeCrear> {
    const e = EntradaDeCrear.parse(entrada);
    return this.unaVez(e.identidad, `crear:${e.idempotencia}`, async () => {
      const personaId = this.d.nuevoId();
      const azar0 = nuevoAzar(e.semilla ?? semillaDe(e.idempotencia));
      const r = generarRasgos(azar0);
      const df = generarDefectos(r.azar);
      const ficha: FichaDelProveedor = {
        personaId,
        nombre: e.nombre,
        estado: 'activa',
        creadaEnMs: this.d.ahora(),
        ...(e.personalidadInicial ? { descripcion: e.personalidadInicial } : {}),
        rasgos: r.rasgos,
        defectos: df.defectos,
        relaciones: {},
        memoria: memoriaVacia(personaId),
        historial: historialVacio(personaId),
      };
      await this.d.repo.guardar(e.identidad.mundoId, ficha);
      return { personaId };
    });
  }

  /** Lo único que sale hacia afuera: nunca rasgos, defectos ni números de relación. */
  async consultar(entrada: unknown): Promise<FichaPublica> {
    const e = EntradaDeConsultar.parse(entrada);
    const f = await this.d.repo.leer(e.identidad.mundoId, e.personaId);
    if (!f) throw new PersonaInexistente(e.personaId);
    return fichaPublica(f, e.conId);
  }

  async terminar(entrada: unknown): Promise<void> {
    const e = EntradaDeTerminar.parse(entrada);
    await this.unaVez(e.identidad, `terminar:${e.idempotencia}`, async () => {
      const f = await this.d.repo.leer(e.identidad.mundoId, e.personaId);
      if (!f) throw new PersonaInexistente(e.personaId);
      if (f.estado === 'activa') await this.d.repo.guardar(e.identidad.mundoId, { ...f, estado: 'terminada', terminadaEnMs: this.d.ahora(), motivoDeTerminacion: e.motivo });
      return true;
    });
  }

  /** Lo que le pasó a la persona y que debe recordar. Los hechos de terceros no entran a su memoria. */
  async evolucionar(entrada: unknown): Promise<void> {
    const e = EntradaDeEvolucionar.parse(entrada);
    await this.unaVez(e.identidad, `evolucionar:${e.idempotencia}`, async () => {
      const f = await this.fichaActiva(e.identidad, e.personaId);
      let memoria: MemoriaDeMiembro = f.memoria;
      let historial: Historial = f.historial;
      for (const h of e.hechosClaros) {
        try {
          historial = anotarHecho(historial, { enMs: h.enMs, clase: h.clase, area: h.area, ...(h.sujeto ? { sujeto: h.sujeto } : {}) });
        } catch (err) {
          if (!(err instanceof HechoInvalido)) throw err;
        }
      }
      e.hechos.forEach((h, i) => {
        if (h.origen === 'tercero') return;
        memoria = agregarDato(memoria, { id: `ev-${e.idempotencia}-${i}`, clase: 'recuerdo', texto: h.texto, origen: h.origen === 'dueno' ? 'dueno-en-chat' : 'miembro', desdeMs: e.ahoraMs }, e.ahoraMs);
      });
      await this.d.repo.guardar(e.identidad.mundoId, { ...f, memoria, historial });
      return true;
    });
  }

  /** Para la migración: sube una persona que ya existía. Idempotente: repetirla deja lo mismo. */
  /** El texto de área del alta: lo escribe el modelo con lo concreto del puesto; si falla o no sirve, queda el de respaldo. */
  private async areasDelAlta(e: EntradaDeAlta): Promise<{ readonly areas: readonly string[] | undefined; readonly funcion?: string; readonly funcionesPropias?: 'todas' | readonly string[] }> {
    if (!e.rol) return { areas: e.areas };
    try {
      const bruta = await this.d.modelo.generar({ sistema: sistemaDeArea(), usuario: usuarioDeArea(e.rol, e.funciones ?? []), limiteTokensSalida: 700, formato: FORMATO_DE_AREA });
      const texto = areaDeLaSalida(bruta);
      const funcion = funcionDeLaSalida(bruta);
      const funcionesPropias = funcionesDeLaSalida(bruta, e.funciones ?? []);
      if (texto) return { areas: [texto], ...(funcion ? { funcion } : {}), ...(funcionesPropias ? { funcionesPropias } : {}) };
    } catch {
      // El alta no se frena porque el modelo falle: queda la plantilla.
    }
    return { areas: e.areas };
  }

  /**
   * Una persona que nace sin nombre: el modelo escribe quién es, con su personalidad delante. Si no contesta algo válido, el
   * alta falla y el mundo la sigue teniendo pendiente: no se la inventa con una lista (N1).
   */
  private async identidadDelAlta(e: EntradaDeAlta, rasgos: Rasgos): Promise<{ readonly nombre: string; readonly descripcion: string; readonly sueldoPedido?: number | undefined }> {
    const yaExisten = (await this.d.repo.listar(e.identidad.mundoId)).map((f) => f.nombre);
    const conSueldo = !!e.perfil?.mercado;
    // El género lo sortea el proveedor (azar propio, determinístico por persona): si lo decidiera el modelo, saldría siempre parecido.
    const genero = enteroEntre(nuevoAzar(semillaDe(`${e.identidad.mundoId}/${e.personaId}${sal(e)}/genero`)), 0, 1).valor === 0 ? ('mujer' as const) : ('hombre' as const);
    const contexto = { ...(e.perfil ?? {}), genero, personalidad: describirRasgos(rasgos), yaExisten };
    const esquema = esquemaDeIdentidad(yaExisten, conSueldo);
    const { p } = await this.generarValida(
      () => this.d.modelo.generar({ sistema: sistemaDeIdentidad(conSueldo), usuario: usuarioDeIdentidad(contexto), limiteTokensSalida: 400, formato: conSueldo ? FORMATO_DE_IDENTIDAD_CON_SUELDO : FORMATO_DE_IDENTIDAD }),
      (bruta) => esquema.safeParse(bruta),
    );
    if (!p.success) throw new Error('El modelo no escribió una identidad válida.');
    return conSueldo ? p.data : { nombre: p.data.nombre, descripcion: p.data.descripcion };
  }

  /** Registra a una persona del mundo: la crea si falta y le abre la relación inicial si todavía no la tiene. Idempotente por naturaleza. */
  async alta(entrada: unknown): Promise<void> {
    const e = EntradaDeAlta.parse(entrada);
    const previa = await this.d.repo.leer(e.identidad.mundoId, e.personaId);
    const yaTieneArea = !!previa && interesesDe(previa.memoria, e.ahoraMs).some((i) => i.clase === 'area');
    const delPuesto = yaTieneArea ? { areas: undefined } : await this.areasDelAlta(e);
    const areas = delPuesto.areas;
    const funcion = 'funcion' in delPuesto ? delPuesto.funcion : undefined;
    const funcionesPropias = 'funcionesPropias' in delPuesto ? delPuesto.funcionesPropias : undefined;
    if (!previa) {
      let rasgos = e.rasgos as Rasgos | undefined;
      let defectos = e.defectos as Defecto[] | undefined;
      if (!rasgos) {
        const r = generarRasgos(nuevoAzar(semillaDe(`${e.identidad.mundoId}/${e.personaId}${sal(e)}`)));
        rasgos = r.rasgos;
        defectos = defectos ?? [...generarDefectos(r.azar).defectos];
      }
      const identidad: { readonly nombre: string; readonly descripcion?: string | undefined; readonly sueldoPedido?: number | undefined } = e.nombre ? { nombre: e.nombre } : await this.identidadDelAlta(e, rasgos);
      await this.d.repo.guardar(e.identidad.mundoId, {
        personaId: e.personaId,
        nombre: identidad.nombre,
        ...(identidad.descripcion ? { descripcion: identidad.descripcion } : {}),
        ...(funcion ? { funcion } : {}),
        ...(funcionesPropias ? { funcionesPropias } : {}),
        ...(identidad.sueldoPedido !== undefined ? { pretension: identidad.sueldoPedido } : {}),
        estado: 'activa',
        creadaEnMs: e.ahoraMs,
        rasgos,
        defectos: defectos ?? [],
        relaciones: e.trataCon ? { [e.trataCon]: RELACION_INICIAL } : {},
        memoria: conAreas(memoriaVacia(e.personaId), areas, e.ahoraMs),
        historial: historialVacio(e.personaId),
      });
      return;
    }
    let ficha = previa;
    if (e.trataCon && !(e.trataCon in ficha.relaciones)) ficha = { ...ficha, relaciones: { ...ficha.relaciones, [e.trataCon]: RELACION_INICIAL } };
    // Una persona que ya existía (un candidato al que contrataron) recibe lo que le importa por su puesto, una sola vez.
    if (areas?.length) ficha = { ...ficha, memoria: conAreas(ficha.memoria, areas, e.ahoraMs), ...(funcion ? { funcion } : {}), ...(funcionesPropias ? { funcionesPropias } : {}) };
    if (ficha !== previa) await this.d.repo.guardar(e.identidad.mundoId, ficha);
  }

  async importar(entrada: unknown): Promise<void> {
    const e = EntradaDeImportar.parse(entrada);
    const previa = await this.d.repo.leer(e.identidad.mundoId, e.personaId);
    if (previa) return;
    const memoria = (e.memoria as MemoriaDeMiembro | undefined) ?? memoriaVacia(e.personaId);
    const historial = (e.historial as Historial | undefined) ?? historialVacio(e.personaId);
    await this.d.repo.guardar(e.identidad.mundoId, {
      personaId: e.personaId,
      nombre: e.nombre,
      estado: 'activa',
      creadaEnMs: e.ahoraMs,
      rasgos: e.rasgos as Rasgos,
      defectos: e.defectos as Defecto[],
      relaciones: e.relaciones,
      memoria,
      historial,
    });
  }

  /**
   * Le pide la salida al modelo y, si no pasa el esquema (una clave mal escrita) o ni siquiera es JSON (el modelo a veces
   * contesta en prosa), se la vuelve a pedir hasta el tope de reintentos. Si el último intento también falla por no ser
   * JSON, el error se propaga como antes.
   */
  private async generarValida<T>(generar: () => Promise<unknown>, validar: (bruta: unknown) => z.ZodSafeParseResult<T>): Promise<{ p: z.ZodSafeParseResult<T>; reintentos: number }> {
    let reintentos = 0;
    for (;;) {
      let p: z.ZodSafeParseResult<T> | undefined;
      let fallo: unknown;
      try {
        p = validar(await generar());
      } catch (e) {
        fallo = e;
      }
      if (p?.success || reintentos >= MAX_REINTENTOS_POR_SALIDA_INVALIDA) {
        if (p) return { p, reintentos };
        throw fallo;
      }
      reintentos++;
    }
  }

  async despertar(entrada: unknown): Promise<SalidaDeDespertar> {
    const e = EntradaDeDespertar.parse(entrada);
    const id = e.identidad;
    return this.unaVez(id, `despertar:${e.idempotencia}`, async () => {
      const f = await this.fichaActiva(id, e.personaId);
      if ((await this.d.repo.contarDespertares(id.mundoId, e.personaId, e.ahoraMs - HORA_MS)) >= MAX_DESPERTARES_POR_PERSONA_POR_HORA) throw new DemasiadosDespertares();

      const catalogo = catalogoDelPuesto(e.catalogo, f, e.ahoraMs);
      const contexto = armarContexto({
        rol: e.rol,
        funcion: f.funcion,
        nombre: f.nombre,
        personalidad: [...describirRasgos(f.rasgos), ...(f.descripcion ? [f.descripcion] : [])],
        relacion: describirRelacion(relacionCon(f, e.duenoId)),
        memoria: vigentes(f.memoria, e.ahoraMs).filter((x) => x.clase !== 'interes').map((x) => x.texto),
        intereses: interesesDe(f.memoria, e.ahoraMs).map((i) => ({ id: i.id, texto: i.texto, clase: i.clase })),
        ubicacion: e.ubicacion,
        motivo: e.motivo,
        novedades: e.novedades,
        catalogo,
        ahoraMs: e.ahoraMs,
        instruccionesDelJuego: e.instruccionesDelJuego,
      });

      // Un fallo del modelo no se cachea: la próxima llamada con la misma clave vuelve a intentar.
      const { p, reintentos } = await this.generarValida(() => this.d.modelo.generar({ sistema: instruccionesDelSistema(), usuario: contexto, limiteTokensSalida: LIMITE_TOKENS_DE_SALIDA }), (b) => SalidaDelModelo.safeParse(b));
      const descartes: readonly string[] = [...(reintentos > 0 ? ['reintento-por-salida-invalida'] : []), ...(p.success ? [] : ['salida-invalida'])];
      const salidaModelo: z.infer<typeof SalidaDelModelo> = p.success ? p.data : {};

      const limpia = depurarSalida(salidaModelo, { catalogo, motivo: e.motivo, ahoraMs: e.ahoraMs, secretos: f.defectos, memoriaPermitida: e.memoriaPermitida });
      const todos = [...descartes, ...limpia.descartes];

      let ficha: FichaDelProveedor = f;
      const descartesDeMemoria: string[] = [];
      const guardar = (dato: Parameters<typeof agregarDato>[1]): void => {
        try {
          ficha = { ...ficha, memoria: agregarDato(ficha.memoria, dato, e.ahoraMs) };
        } catch (err) {
          if (!(err instanceof MemoriaInvalida)) throw err;
          descartesDeMemoria.push('memoria-invalida');
        }
      };
      if (limpia.recuerdo) guardar({ id: `r-${e.idempotencia}`, clase: 'recuerdo', texto: limpia.recuerdo, origen: 'dueno-en-chat', desdeMs: e.ahoraMs });
      for (const [clase, x] of [['criterio', limpia.criterio], ['costumbre', limpia.costumbre]] as const) {
        if (x) guardar({ id: `${clase}-${Object.keys(x.estructura).sort().join('+')}`, clase, texto: x.texto.slice(0, MAX_LARGO_DEL_TEXTO), estructura: x.estructura, origen: 'dueno-en-chat', desdeMs: e.ahoraMs });
      }
      if (limpia.anotarInteres) {
        try {
          const dias = limpia.anotarInteres.venceEnDias;
          ficha = { ...ficha, memoria: altaDeInteres(ficha.memoria, { id: `i-${e.idempotencia}`.slice(0, 64), clase: 'propio', texto: limpia.anotarInteres.texto, ...(dias !== undefined ? { venceMs: e.ahoraMs + Math.round(dias * DIA_MS) } : {}) }, e.ahoraMs) };
        } catch (err) {
          if (!(err instanceof MemoriaInvalida)) throw err;
          descartesDeMemoria.push('interes-invalido');
        }
      }
      if (limpia.bajarInteres) {
        // Solo los propios: los de área vienen con el rol.
        const baja = interesesDe(ficha.memoria, e.ahoraMs).find((i) => i.id === limpia.bajarInteres!.id);
        if (baja?.clase === 'propio') ficha = { ...ficha, memoria: bajaDeInteres(ficha.memoria, baja.id) };
        else descartesDeMemoria.push(baja ? 'baja-de-interes-de-area' : 'baja-de-interes-inexistente');
      }
      if (limpia.relacion) {
        const actual = relacionCon(ficha, e.duenoId);
        ficha = { ...ficha, relaciones: { ...ficha.relaciones, [e.duenoId]: ajustarRelacion(actual, limpia.relacion) } };
      }
      if (ficha !== f) await this.d.repo.guardar(id.mundoId, ficha);
      await this.d.repo.registrarDespertar(id.mundoId, e.personaId, { enMs: e.ahoraMs, motivo: e.motivo.tipo, origen: e.motivo.origen, funcionPropuesta: limpia.accion?.funcion, descartes: [...todos, ...descartesDeMemoria] });

      const armada = SalidaDeDespertar.safeParse({
        idempotencia: e.idempotencia,
        ...(limpia.accion ? { accion: limpia.accion } : {}),
        ...(limpia.preguntaAlDueno ? { preguntaAlDueno: limpia.preguntaAlDueno } : {}),
        ...(limpia.mensaje ? { mensaje: limpia.mensaje } : {}),
        ...(limpia.pideDespertarEnMs !== undefined ? { pideDespertarEnMs: limpia.pideDespertarEnMs } : {}),
      });
      return armada.success ? armada.data : { idempotencia: e.idempotencia };
    });
  }

  /** ¿Le toca reflexionar? Barato: no llama al modelo. */
  async reflexionDebida(entrada: unknown): Promise<boolean> {
    const e = EntradaDeReflexionDebida.parse(entrada);
    const f = await this.d.repo.leer(e.identidad.mundoId, e.personaId);
    return !!f && reflexionDebida(f, e.ahoraMs);
  }

  /**
   * La persona repasa lo que le pasó y puede concluir algo (una postura), ajustar cómo se siente con el dueño o dejar un
   * aviso anónimo. Si todavía no le tocaba, no se llama al modelo. Si el modelo falla, nada se guarda y se reintenta.
   */
  async reflexionar(entrada: unknown): Promise<TSalidaDeReflexionar> {
    const e = EntradaDeReflexionar.parse(entrada);
    return this.unaVez(e.identidad, `reflexionar:${e.idempotencia}`, async () => {
      const f = await this.fichaActiva(e.identidad, e.personaId);
      if (!reflexionDebida(f, e.ahoraMs)) return { hecha: false, aplicadas: 0, rechazadas: 0, casos: [] };
      const hastaMs = hastaDeReflexion(f);
      const { p } = await this.generarValida(() => this.d.modelo.generar({ sistema: sistemaDeReflexion(), usuario: usuarioDeReflexion(f, e.duenoId, e.ahoraMs), limiteTokensSalida: 400, formato: FORMATO_DE_REFLEXION }), (b) => SalidaDeLaReflexion.safeParse(b));
      const propuestas: readonly PropuestaDeReflexion[] = p.success ? p.data.propuestas : [];
      const r = aplicarReflexion(f, e.duenoId, propuestas, hastaMs, e.ahoraMs);
      await this.d.repo.guardar(e.identidad.mundoId, r.ficha);
      await this.d.repo.registrarDespertar(e.identidad.mundoId, e.personaId, { enMs: e.ahoraMs, motivo: 'reflexion', origen: 'sistema', descartes: [...(p.success ? [] : ['salida-invalida']), ...r.rechazadas.map((x) => `rechazada:${x.motivo}`.slice(0, 80))] });
      return SalidaDeReflexionar.parse({ hecha: true, aplicadas: r.aplicadas.length, rechazadas: r.rechazadas.length, casos: r.casos.map((c) => ({ area: c.area, disparador: c.disparador, cambio: c.cambio })) });
    });
  }

  /**
   * Poda de lo que crece: los candidatos que nadie contrató (sin trato con ninguna empresa, pasado su plazo) se dan de baja,
   * y se borran registros, respuestas guardadas y personas terminadas que ya cumplieron su archivo.
   */
  async limpiar(identidad: Identidad, ahoraMs: number): Promise<number> {
    let bajas = 0;
    for (const f of await this.d.repo.listar(identidad.mundoId)) {
      if (f.estado !== 'activa' || Object.keys(f.relaciones).length > 0 || f.creadaEnMs >= ahoraMs - GUARDAR_CANDIDATO_SIN_CONTRATAR_DIAS * DIA_MS) continue;
      await this.d.repo.guardar(identidad.mundoId, { ...f, estado: 'terminada', terminadaEnMs: ahoraMs, motivoDeTerminacion: 'candidato-no-contratado' });
      bajas++;
    }
    return bajas + (await this.limpiarArchivo(identidad, ahoraMs));
  }

  /** Cada módulo poda lo suyo: la limpieza programada recorre todos los mundos del proveedor. */
  async limpiarTodo(ahoraMs: number): Promise<number> {
    let n = 0;
    for (const mundoId of await this.d.repo.mundos()) n += await this.limpiar({ clienteId: 'light-delay', mundoId }, ahoraMs);
    return n;
  }

  private limpiarArchivo(identidad: Identidad, ahoraMs: number): Promise<number> {
    return this.d.repo.limpiar(identidad.mundoId, {
      registroMs: ahoraMs - GUARDAR_REGISTRO_DE_DESPERTARES_DIAS * DIA_MS,
      respuestasMs: ahoraMs - GUARDAR_IDEMPOTENCIA_DE_DESPERTARES_DIAS * DIA_MS,
      terminadasMs: ahoraMs - GUARDAR_PERSONA_TERMINADA_DIAS * DIA_MS,
    });
  }
}
