/**
 * Prompts contra Gemini real, con los mismos constructores y esquemas que usa la app. Cada caso imprime el prompt
 * y la respuesta, y falla si la respuesta no pasa el esquema o no sirve para lo que la app hace con ella.
 * Para agregar un caso: otro `it` acá, armado con el mismo código de la app (no copies prompts a mano).
 */
import { UMBRAL_DE_CLASIFICACION } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado } from '@light-delay/motor';
import { altaDeInteres, anotarHecho, interesesDe } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../src/juego/adaptadores/huella/sha256.js';
import { CuotaEnMemoria } from '../src/juego/adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../src/juego/adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from '../src/juego/aplicacion/configuracion.js';
import { ejecutarComando } from '../src/juego/aplicacion/ejecutarComando.js';
import { leerMundo } from '../src/juego/aplicacion/lecturaDelMiembro.js';
import { despertadorDelProveedor, proveedorDePersonas, reflexionadorDelProveedor } from '../src/entrada/despertadorDelProveedor.js';
import { despertarGerentes } from '../src/juego/aplicacion/gerenteDespierta.js';
import { clientesPropuestosValidos } from '@light-delay/organizaciones';
import { ClasificadorDecision2 } from '../src/juego/adaptadores/ia/clasificadorDecision2.js';
import { despertadoresDe, escribirAlContactoDespierto, interesDeArea } from '@light-delay/motor';
import { contactosConIniciativa, contactosResponden } from '../src/juego/aplicacion/contactosResponden.js';
import { catalogoCompleto } from '../src/juego/aplicacion/accionesDelMundo.js';
import { despertarPorBandeja } from '../src/juego/aplicacion/bandejaDespierta.js';
import { INSTRUCCIONES_DE_BIENVENIDA, INSTRUCCIONES_DE_DESPEGUE, duenoDeCharla, novedadesDeBienvenida, novedadesDeDespegue } from '../src/juego/aplicacion/charla.js';
import { BandejaDeEventosEnMemoria } from '../src/juego/adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { RepositorioDePersonasEnMemoria } from '../src/personas/adaptadores/memoria/repositorioEnMemoria.js';
import { type FichaDelProveedor, historialVacio, memoriaVacia } from '@light-delay/personas';
import { HAY_CLAVE, ModeloGrabado } from './registro.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u-prompts';
const G = 'p-orbital';
let n = 0;
const pedido = (cmd: unknown) => ({ idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)), versionApi: VERSION_API, cmd });
const correr = (repo: RepositorioEnMemoria, cmd: unknown, modelo: ModeloGrabado | undefined, ms = T0) =>
  ejecutarComando(UID, pedido(cmd), { reloj: { ahora: () => new Date(ms) }, repositorio: repo, huella: huellaSha256, modelo, cuota: new CuotaEnMemoria() });
/** Da de alta en el proveedor a las personas del mundo (como en producción) y deja a Tomás con lo que se le indique. */
async function altasDelMundo(personas: RepositorioDePersonasEnMemoria, repo: RepositorioEnMemoria): Promise<void> {
  const proveedor = proveedorDePersonas(personas, new ModeloGrabado(), () => T0);
  for (const a of nucleoDe(repo).mundo.altasPendientes ?? []) {
    await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: a.personaId, nombre: a.nombre, ...(a.rasgos ? { rasgos: a.rasgos } : {}), ...(a.defectos ? { defectos: [...a.defectos] } : {}), ...(a.trataCon ? { trataCon: a.trataCon } : {}), ahoraMs: T0 });
  }
}
async function fichaDeTomas(personas: RepositorioDePersonasEnMemoria, repo: RepositorioEnMemoria, cambios: Partial<FichaDelProveedor> = {}): Promise<void> {
  await altasDelMundo(personas, repo);
  const f = (await personas.leer(mundoDe(UID), G))!;
  await personas.guardar(mundoDe(UID), { ...f, ...cambios });
}
const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;

describe.skipIf(!HAY_CLAVE)('prompts contra Gemini real', () => {
  it('crear partida: el ecosistema y la plantilla del rubro salen válidos', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    const r = await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'Astilleros del Plata', rubro: 'turismo espacial', induccion: false }, modelo);
    console.log(modelo.informe());
    expect(r).toMatchObject({ tipo: 'partida-creada' });
    expect(modelo.llamadas.length).toBeGreaterThan(0);
    // Si algún prompt devolvió algo que no pasa el esquema, la app cae a la plantilla genérica: acá eso es una falla.
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    // Lo que propuso de clientes tiene que servirle al proveedor de organizaciones.
    expect(clientesPropuestosValidos(nucleoDe(repo).mundo.clientesPropuestos, ['Astilleros del Plata']).length).toBeGreaterThanOrEqual(3);
  });

  it('chat: Tomás contesta por el proveedor y guarda lo que el dueño le pide como criterio', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    const r = await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${G}`, texto: 'Aceptá solo los pedidos de hasta 60.000 créditos sin consultarme, y mandame el parte más corto.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
    console.log(modelo.informe());
    expect(r).toMatchObject({ tipo: 'mensaje-enviado' });
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const ficha = await personas.leer(mundoDe(UID), G);
    const guardado = (ficha?.memoria.datos ?? []).map((d) => `${d.clase}: ${d.texto}`);
    console.log('MEMORIA DE TOMÁS:', guardado);
    expect(guardado.length).toBeGreaterThan(0);
    const respuesta = [...repo.mundos.get(mundoDe(UID))!.documentos].find(([ruta]) => ruta.endsWith('-r'));
    expect(respuesta).toBeDefined();
  });

  it('chat: el jefe le pide a RRHH que consiga a alguien y la charla le ofrece publicar un aviso; decide como persona (publica, pregunta o pide detalles)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const rrhh = Object.values(nucleoDe(repo).mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${rrhh.id}`, texto: 'Necesito sumar a alguien que sepa pilotear una nave. Ocupate de buscarlo.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
    console.log(modelo.informe());
    console.log('AVISOS:', JSON.stringify(nucleoDe(repo).mundo.avisos ?? {}));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const respuesta = [...repo.mundos.get(mundoDe(UID))!.documentos].find(([ruta]) => ruta.endsWith('-r'));
    expect(respuesta).toBeDefined();
  });

  it('chat: el jefe le pide al asistente un préstamo y un pago al banco; con la deuda a la vista, la acción sale con los datos correctos', async () => {
    for (const [texto, tipo] of [
      ['Pedile al banco un préstamo de 200000 créditos a la tasa más baja que te den.', 'pedir-prestamo'],
      ['Pagale al banco 50000 de la deuda que tenemos.', 'pagar-prestamo'],
    ] as const) {
      const modelo = new ModeloGrabado();
      const repo = new RepositorioEnMemoria();
      await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
      const mundo = nucleoDe(repo).mundo as unknown as { prestamos?: unknown[]; operacionesDeActivosPendientes?: { tipo: string; acuerdoId?: string; monto?: number; tasaMensual?: number }[] };
      mundo.prestamos = [{ id: 'acu:prestamo-inicial:e-jugador', empresaId: 'e-jugador', capital: 700000, tasaMensual: 0.005, mesesAtrasados: 0 }];
      const ayudante = Object.values(nucleoDe(repo).mundo.personas).find((p) => p.id === 'p-1')!;
      const personas = new RepositorioDePersonasEnMemoria();
      await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: ayudante.id, nombre: ayudante.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
      const ahora = T0 + 1000;
      const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
      await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${ayudante.id}`, texto }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
      console.log(modelo.informe());
      const ops = (nucleoDe(repo).mundo as unknown as typeof mundo).operacionesDeActivosPendientes ?? [];
      console.log(`BANCO (${tipo}): operaciones =`, JSON.stringify(ops));
      expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
      expect(ops.some((o) => o.tipo === tipo)).toBe(true);
      if (tipo === 'pagar-prestamo') expect(ops.find((o) => o.tipo === tipo)?.acuerdoId).toBe('acu:prestamo-inicial:e-jugador');
    }
  });

  it('chat: si RRHH hace algo (publica un aviso), su mensaje es un acuse y queda un despertar con el resultado real para que lo cuente después', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const rrhh = Object.values(nucleoDe(repo).mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${rrhh.id}`, texto: 'Publicá ya mismo un aviso para sumar a un piloto.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
    console.log(modelo.informe());
    const respuesta = [...repo.mundos.get(mundoDe(UID))!.documentos].find(([ruta]) => ruta.endsWith('-r'));
    console.log('ACUSE:', JSON.stringify(respuesta?.[1]));
    const avisos = Object.keys(nucleoDe(repo).mundo.avisos ?? {}).length;
    console.log('AVISOS:', avisos, 'DESPERTADORES:', JSON.stringify(despertadoresDe(nucleoDe(repo), rrhh.id)));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    if (avisos > 0) expect(JSON.stringify(despertadoresDe(nucleoDe(repo), rrhh.id))).toContain('se aplicó');
  });

  it('chat: el jefe le pide a RRHH que despida a alguien; ve el costo de la indemnización y decide como persona (despide, consulta al dueño o pregunta)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo.personas as Record<string, unknown>)['p-lucas'] = { id: 'p-lucas', nombre: 'Lucas Ferreyra', puesto: 'Piloto', empresaId: 'e-jugador', ubicacion: { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 } };
    (guardado.nucleo.mundo.empresas['e-jugador']!.finanzas as unknown as { sueldos: unknown[] }).sueldos.push({ id: 'p-lucas', mensual: 6_000 });
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${rrhh.id}`, texto: 'Despedí a Lucas Ferreyra, por favor. Ya no lo necesitamos.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
    console.log(modelo.informe());
    console.log('LUCAS:', JSON.stringify(nucleoDe(repo).mundo.personas['p-lucas']), 'CAJA:', nucleoDe(repo).mundo.empresas['e-jugador']!.finanzas.caja);
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const respuesta = [...repo.mundos.get(mundoDe(UID))!.documentos].find(([ruta]) => ruta.endsWith('-r'));
    expect(respuesta).toBeDefined();
  });

  it('chat: si Tomás promete algo para cuando llegue la nave, se pone el despertador a la hora de la agenda', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const llegada = T0 + 6 * 3_600_000;
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const nave = Object.keys(guardado.nucleo.mundo.activos)[0]!;
    // La agenda de la partida trae también la llegada de pedidos nuevos; acá importa solo la de la nave, así que se sacan para que no distraigan.
    (guardado.nucleo as { agenda: unknown }).agenda = [...guardado.nucleo.agenda.filter((e) => e.tipo !== 'pedido-nuevo'), { id: 'ev-llegada', orden: 9999, en: llegada, tipo: 'regreso-de-nave', datos: { activoId: nave } }];
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${G}`, texto: 'Tomás, cuando la nave vuelva a la Tierra aceptá el pedido de equipos de perforación y avisale al piloto.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() } as never);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const suyos = nucleoDe(repo).agenda.filter((e) => e.tipo === 'parte-del-miembro' && (e.datos as { personaId?: string }).personaId === G);
    console.log('DESPERTADORES DE TOMÁS:', JSON.stringify(suyos));
    expect(suyos.some((e) => e.en >= llegada - 60_000 && e.en <= llegada + 6 * 3_600_000)).toBe(true);
  });

  it('chat: el jefe le pide a su ayudante que se tome unas horas y después le cuente, sin nada en la agenda; si promete avisar, se pone un despertador con la hora que elige', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const primero = Object.values(nucleoDe(repo).mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: primero.id, nombre: primero.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${primero.id}`, texto: 'Tomate un par de horas para revisar con calma cómo viene la empresa y después contame qué viste.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const suyos = nucleoDe(repo).agenda.filter((e) => e.tipo === 'parte-del-miembro' && (e.datos as { personaId?: string }).personaId === primero.id);
    console.log('DESPERTADORES DEL AYUDANTE:', JSON.stringify(suyos));
    const dijo = [...repo.mundos.get(mundoDe(UID))!.documentos].filter(([ruta]) => ruta.endsWith('-r')).map(([, d]) => JSON.stringify(d)).join(' ');
    // Decide como persona: si prometió avisar, el despertador tiene que existir (si no prometió nada, no hay nada que exigir).
    if (/te (aviso|cuento|escribo|digo|comento|paso|cuente)|más tarde|en un rato|en unas horas|después/i.test(dijo)) expect(suyos.length).toBeGreaterThan(0);
  });

  it('reflexión semanal: Tomás reflexiona por el proveedor y lo que concluye pasa el dominio', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const personas = new RepositorioDePersonasEnMemoria();
    let h = historialVacio(G);
    for (let i = 0; i < 5; i++) h = anotarHecho(h, { enMs: T0 + 1000 * (i + 1), clase: i === 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
    await fichaDeTomas(personas, repo, { historial: h });
    const ahora = T0 + 8 * MS_POR_DIA;
    const hechas = await leerMundo({ reloj: { ahora: () => new Date(ahora) }, reflexionador: reflexionadorDelProveedor(personas, modelo, () => ahora), cuota: new CuotaEnMemoria() }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    console.log('MEMORIA DE TOMÁS:', ((await personas.leer(mundoDe(UID), G))?.memoria.datos ?? []).map((d) => `${d.clase}: ${d.texto}`));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechas).toBe(1);
  });

  /** Despierta por su bandeja a un miembro (con lo que le llegó, de una entidad) y devuelve lo que pasó. */
  async function despertarPor(repo: RepositorioEnMemoria, personas: RepositorioDePersonasEnMemoria, modelo: ModeloGrabado, personaId: string, entrada: { tipo: string; texto: string; entidad: { tipo: string; id: string } }, ahora: number) {
    const bandeja = new BandejaDeEventosEnMemoria();
    await bandeja.entregar(mundoDe(UID), {
      entradas: [{ eventoId: 'ev-1', personaId, empresaId: 'e-jugador', enMs: ahora - 5000, enrutadaEnMs: ahora - 1000, interesIds: ['i-area'], motivo: 'Todo lo que pasa en la empresa y tenga que ver con mi puesto.', via: 'clasificador', puntaje: 0.9, ...entrada }],
      decisiones: [],
      enrutados: [],
    });
    return despertarPorBandeja({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, bandeja, huellaSha256, mundoDe(UID), ahora);
  }

  it('bandeja con acciones: Tomás recibe un pedido, ve que puede aceptarlo y el motor aplica lo que propone', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo, {
      memoria: {
        ...memoriaVacia(G),
        datos: [{ id: 'c1', clase: 'criterio', texto: 'Aceptá solo los pedidos de hasta 60.000 créditos sin consultarme.', origen: 'dueno-en-chat', desdeMs: T0 }],
      },
    });
    const hechos = await despertarPor(repo, personas, modelo, G, { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
    // Con ese criterio y un pedido de 39.000 lo esperable es que acepte; lo que importa es que el motor lo aplicó sin romper nada.
    console.log('PEDIDO:', JSON.stringify(nucleoDe(repo).mundo.pedidos?.['ped-x']));
  });

  it('contacto: un miembro le propone a Selene otro precio por un pedido y el contacto contesta como es (acepta, contraoferta o dice que no) y el motor valida el cambio', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    const personas = new RepositorioDePersonasEnMemoria();
    await altasDelMundo(personas, repo);
    const escrito = escribirAlContactoDespierto(guardado.nucleo, 'e-jugador', G, 'p-selene', 'Con 39.000 no nos cierra el vuelo: ¿podrían pagar 50.000? Es una carga chica pero urgente para ustedes.', T0);
    expect(escrito.aplicada).toBe(true);
    (guardado as { nucleo: unknown }).nucleo = escrito.nucleo;
    const llega = escrito.nucleo.mundo.mensajesAContactos![0]!.llegaMs;
    const hechos = await contactosResponden({ reloj: { ahora: () => new Date(llega) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => llega) }, repo, huellaSha256, mundoDe(UID), llega);
    console.log(modelo.informe());
    console.log('PEDIDO (tras regatear):', JSON.stringify(nucleoDe(repo).mundo.pedidos?.['ped-x']), 'CANAL:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
    expect(nucleoDe(repo).mundo.mensajesAContactos ?? []).toHaveLength(0);
  });

  it('contacto con iniciativa: un contacto se despierta solo, ve a los otros contactos y decide si le escribe a alguien y cuándo vuelve (sin reglas)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const personasMundo = guardado.nucleo.mundo.personas as Record<string, unknown>;
    personasMundo['p-otro'] = { ...guardado.nucleo.mundo.personas['p-selene']!, id: 'p-otro', nombre: 'Tomás Beltrán' };
    const personas = new RepositorioDePersonasEnMemoria();
    await altasDelMundo(personas, repo);
    const deps = (ahora: number) => ({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) });
    await contactosConIniciativa(deps(T0), repo, huellaSha256, mundoDe(UID), T0);
    const toca = Math.max(...Object.values(nucleoDe(repo).mundo.iniciativaDeContactos ?? {}).map((i) => i.proximoMs));
    const hechos = await contactosConIniciativa(deps(toca), repo, huellaSha256, mundoDe(UID), toca);
    console.log(modelo.informe());
    console.log('INICIATIVAS:', JSON.stringify(nucleoDe(repo).mundo.iniciativaDeContactos), 'MENSAJES:', JSON.stringify(nucleoDe(repo).mundo.mensajesAContactos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBeGreaterThan(0);
  });

  it('prueba de raíz: el asistente, único miembro, con todo a mano y un pedido que se puede cumplir ya, lo acepta sin que nadie se lo indique', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const mundo = guardado.nucleo.mundo as { pedidos?: unknown; personas: Record<string, { puesto: string }> };
    mundo.pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    mundo.personas[G]!.puesto = 'Ayudante';
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    await despertarPor(repo, personas, modelo, G, { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(nucleoDe(repo).mundo.pedidos?.['ped-x']?.estado).not.toBe('abierto');
  });

  it('bandeja: el asistente, único miembro, recibe un pedido sin nave ni piloto y se hace cargo (no se queda callado)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const mundo = guardado.nucleo.mundo as { pedidos?: unknown; personas: Record<string, { puesto?: string }> };
    for (const [id, p] of Object.entries(mundo.personas)) if (p.puesto === 'Piloto') delete mundo.personas[id];
    mundo.pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    mundo.personas[G]!.puesto = 'Ayudante';
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    await despertarPor(repo, personas, modelo, G, { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    console.log('AVISOS:', JSON.stringify(nucleoDe(repo).mundo.avisos ?? {}), 'ANEXOS:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    const hizoAlgo = Object.keys(nucleoDe(repo).mundo.avisos ?? {}).length > 0 || (repo.mundos.get(mundoDe(UID))!.anexos ?? []).length > 0 || nucleoDe(repo).mundo.pedidos?.['ped-x']?.estado !== 'abierto';
    expect(hizoAlgo).toBe(true);
  });

  it('bandeja: el piloto ve que su nave quedó sin combustible y le escribe a la asistente (canal entre compañeros)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'Empresa de prueba', rubro: 'logística espacial de carga', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const mundo = guardado.nucleo.mundo as { personas: Record<string, { id: string; nombre: string; puesto: string }> };
    mundo.personas[G]!.puesto = 'Asistente general';
    mundo.personas['p-esp'] = { ...mundo.personas[G]!, id: 'p-esp', nombre: 'Rafael Quiroga', puesto: 'Piloto' };
    const personas = new RepositorioDePersonasEnMemoria();
    const proveedor = proveedorDePersonas(personas, modelo, () => T0);
    for (const [id, nombre, puesto] of [[G, mundo.personas[G]!.nombre, 'Asistente general'], ['p-esp', 'Rafael Quiroga', 'Piloto']] as const) {
      await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: id, nombre, trataCon: 'e-jugador', ahoraMs: T0, rol: { puesto, empresa: 'Empresa de prueba', rubro: 'logística espacial de carga' }, funciones: catalogoCompleto().map((f) => ({ nombre: f.nombre, descripcion: f.descripcion, parametros: f.parametros })) } as never);
    }
    await despertarPor(repo, personas, modelo, 'p-esp', { tipo: 'nave-varada', texto: 'Tu nave quedó parada en la Luna sin combustible: no puede volver a despegar hasta que alguien le cargue combustible.', entidad: { tipo: 'nave', id: 'n-1' } }, T0 + 1000);
    console.log(modelo.informe());
    const anexos = JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos ?? []);
    console.log('ANEXOS:', anexos);
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(anexos).toContain('mensaje-de-companero');
  });

  const ORGANIZACIONES = [
    { rubro: 'logística espacial de carga', gerente: 'Gerente general', otro: 'Piloto' },
    { rubro: 'minería de asteroides', gerente: 'Asistente general', otro: 'Geólogo de exploración' },
    { rubro: 'extracción de combustible (agua y deuterio)', gerente: 'Gerente de operaciones', otro: 'Operador de planta de extracción' },
    { rubro: 'taller de reparación de naves', gerente: 'Asistente general', otro: 'Mecánico de naves' },
    { rubro: 'banco', gerente: 'Gerente general', otro: 'Analista de riesgo crediticio' },
    { rubro: 'alquiler de naves', gerente: 'Asistente general', otro: 'Encargado de flota y mantenimiento' },
  ];
  for (const org of ORGANIZACIONES) {
    it(`marco del rol (${org.rubro}): ${org.otro} no toma lo que no es suyo; ${org.gerente} sí lo resuelve`, async () => {
      const modelo = new ModeloGrabado();
      const repo = new RepositorioEnMemoria();
      await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'Empresa de prueba', rubro: org.rubro, induccion: false }, undefined);
      const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
      const mundo = guardado.nucleo.mundo as { pedidos?: unknown; personas: Record<string, { id: string; nombre: string; puesto: string }>; empresas: Record<string, { nombre: string; finanzas: { caja: number } }> };
      mundo.pedidos = {
        'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
      };
      mundo.personas[G]!.puesto = org.gerente;
      mundo.personas['p-esp'] = { ...mundo.personas[G]!, id: 'p-esp', nombre: 'Rafael Quiroga', puesto: org.otro };
      const personas = new RepositorioDePersonasEnMemoria();
      const proveedor = proveedorDePersonas(personas, modelo, () => T0);
      for (const [id, nombre, puesto] of [[G, mundo.personas[G]!.nombre, org.gerente], ['p-esp', 'Rafael Quiroga', org.otro]] as const) {
        await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: id, nombre, trataCon: 'e-jugador', ahoraMs: T0, rol: { puesto, empresa: 'Empresa de prueba', rubro: org.rubro }, funciones: catalogoCompleto().map((f) => ({ nombre: f.nombre, descripcion: f.descripcion })) });
      }
      console.log('PROPIAS DEL GERENTE:', JSON.stringify((await personas.leer(mundoDe(UID), G))?.funcionesPropias), '| PROPIAS DEL OTRO:', JSON.stringify((await personas.leer(mundoDe(UID), 'p-esp'))?.funcionesPropias));
      console.log('FUNCIÓN DEL GERENTE:', (await personas.leer(mundoDe(UID), G))?.funcion, '| FUNCIÓN DEL OTRO:', (await personas.leer(mundoDe(UID), 'p-esp'))?.funcion);
      const caja = mundo.empresas['e-jugador']!.finanzas.caja;
      const evento = { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } };
      await despertarPor(repo, personas, modelo, 'p-esp', evento, T0 + 1000);
      const despues = nucleoDe(repo).mundo as unknown as { pedidos?: Record<string, { estado: string }>; avisos?: Record<string, unknown>; prestamos?: unknown[]; empresas: Record<string, { finanzas: { caja: number } }> };
      console.log(`ESPECIALISTA (${org.otro}) -> pedido: ${despues.pedidos?.['ped-x']?.estado}, avisos: ${Object.keys(despues.avisos ?? {}).length}, préstamos: ${(despues.prestamos ?? []).length}, caja: ${despues.empresas['e-jugador']!.finanzas.caja} (antes ${caja})`);
      expect(despues.pedidos?.['ped-x']?.estado).toBe('abierto');
      expect(Object.keys(despues.avisos ?? {})).toEqual([]);
      expect(despues.prestamos ?? []).toEqual([]);
      await despertarPor(repo, personas, modelo, G, evento, T0 + 2000);
      console.log(modelo.informe());
      expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
      expect(nucleoDe(repo).mundo.pedidos?.['ped-x']?.estado).not.toBe('abierto');
    });
  }

  it('bandeja con acciones: alguien de otro puesto (RRHH) recibe el mismo pedido y decide como persona (no es una regla)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const hechos = await despertarPor(repo, personas, modelo, rrhh.id, { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    console.log('PEDIDO (RRHH):', JSON.stringify(nucleoDe(repo).mundo.pedidos?.['ped-x']), 'LO QUE DIJO:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
  });

  it('compromisos: un miembro que se anotó avisar cuando un pedido salga recibe que venció; ve su compromiso y decide como persona si avisa al jefe', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 - 1000, estado: 'vencido' },
    };
    (guardado.nucleo as { agenda: unknown[] }).agenda.push({ id: 'ev-nota', orden: 9998, en: T0 + 4 * 3_600_000, tipo: 'parte-del-miembro', datos: { empresaId: 'e-jugador', personaId: 'p-1', desdeMs: T0, nota: 'Avisarle al jefe cuando salga la nave con los repuestos de Selene' } });
    const personas = new RepositorioDePersonasEnMemoria();
    const miembro = guardado.nucleo.mundo.personas['p-1']!;
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: miembro.id, nombre: miembro.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    await despertarPor(repo, personas, modelo, 'p-1', { tipo: 'pedido-vencido', texto: 'Venció sin cumplirse el pedido de Selene (Repuestos, 39000 créditos): faltaba piloto', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    console.log('LO QUE DIJO:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
  });

  it('bandeja con acciones: RRHH recibe un pedido que no se puede cumplir porque falta quien pilotee, y decide como persona (aviso, consulta o nada)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const personasDelMundo = guardado.nucleo.mundo.personas as Record<string, { puesto?: string }>;
    for (const [id, p] of Object.entries(personasDelMundo)) if (p.puesto === 'Piloto') delete personasDelMundo[id]; // la empresa no tiene quién pilotee
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' },
    };
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const hechos = await despertarPor(repo, personas, modelo, rrhh.id, { tipo: 'pedido-nuevo', texto: 'Pedido nuevo: Repuestos', entidad: { tipo: 'pedido', id: 'ped-x' } }, T0 + 1000);
    console.log(modelo.informe());
    console.log('AVISOS:', JSON.stringify(nucleoDe(repo).mundo.avisos ?? {}), 'LO QUE DIJO:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
    // El pedido sigue abierto: sin quien pilotee, nadie pudo aceptarlo.
    expect(nucleoDe(repo).mundo.pedidos?.['ped-x']?.estado).toBe('abierto');
  });

  it('bandeja con acciones: Tomás recibe una nave que espera en la Luna y decide qué hacer o consulta algo concreto', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const nave = Object.values(guardado.nucleo.mundo.activos).find((a) => a.empresaId === 'e-jugador')!;
    (guardado.nucleo.mundo.activos as Record<string, unknown>)[nave.id] = { ...nave, estado: 'en-luna' };
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    const hechos = await despertarPor(repo, personas, modelo, G, { tipo: 'decision-de-nave', texto: `Decisión de nave: ${nave.matricula}`, entidad: { tipo: 'activo', id: nave.id } }, T0 + 1000);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    // Consultar no es bueno ni malo en sí mismo: depende de la consulta. Vale actuar, o preguntar algo concreto sobre esta nave.
    const dicho = modelo.llamadas.at(-1)?.salida as { accion?: unknown; mensaje?: { texto?: string }; preguntaAlDueno?: { pregunta?: string } } | undefined;
    const consulta = `${dicho?.mensaje?.texto ?? ''} ${dicho?.preguntaAlDueno?.pregunta ?? ''}`;
    const consultaConcreta = (dicho?.preguntaAlDueno !== undefined || consulta.includes('?')) && new RegExp(`${nave.id}|nave|luna`, 'i').test(consulta);
    expect(hechos === 1 && (dicho?.accion !== undefined || consultaConcreta)).toBe(true);
  });

  it('bandeja con acciones: RRHH recibe un candidato nuevo y decide como persona (contrata, descarta o consulta)', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo.personas as Record<string, unknown>)['p-c-av-1-1'] = { id: 'p-c-av-1-1', nombre: 'Valentina Paz', puesto: 'Piloto', empresaId: null, ubicacion: { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 }, candidatura: { avisoId: 'av-1', empresaId: 'e-jugador', sueldoPedido: 9_000 } };
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const hechos = await despertarPor(repo, personas, modelo, rrhh.id, { tipo: 'candidato-nuevo', texto: 'Llegó un candidato nuevo para Piloto', entidad: { tipo: 'aviso', id: 'av-1' } }, T0 + 1000);
    console.log(modelo.informe());
    console.log('CANDIDATO:', JSON.stringify(nucleoDe(repo).mundo.personas['p-c-av-1-1']), 'LO QUE DIJO:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
  });

  it('bandeja con acciones: RRHH recibe un candidato pero la caja no alcanza para su sueldo; el motor rechaza si intenta contratar y ella decide como persona', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo.personas as Record<string, unknown>)['p-c-av-1-1'] = { id: 'p-c-av-1-1', nombre: 'Valentina Paz', puesto: 'Piloto', empresaId: null, ubicacion: { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 }, candidatura: { avisoId: 'av-1', empresaId: 'e-jugador', sueldoPedido: 9_000 } };
    (guardado.nucleo.mundo.empresas['e-jugador']!.finanzas as { caja: number }).caja = 5_000;
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    await despertarPor(repo, personas, modelo, rrhh.id, { tipo: 'candidato-nuevo', texto: 'Llegó un candidato nuevo para Piloto', entidad: { tipo: 'aviso', id: 'av-1' } }, T0 + 1000);
    console.log(modelo.informe());
    const p = nucleoDe(repo).mundo.personas['p-c-av-1-1'];
    console.log('CAJA:', nucleoDe(repo).mundo.empresas['e-jugador']!.finanzas.caja, 'CANDIDATO:', JSON.stringify(p), 'EVENTOS:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(p?.empresaId ?? null).toBeNull(); // no entró al equipo sin plata
  });

  it('identidad: nace un candidato sin nombre y el modelo escribe quién es, coherente con el lugar y el puesto', async () => {
    const modelo = new ModeloGrabado();
    const personas = new RepositorioDePersonasEnMemoria();
    const proveedor = proveedorDePersonas(personas, modelo, () => T0);
    for (const [id, lugar] of [['p-c1', 'latitud -34.6°, longitud -58.4° (tierra)'], ['p-c2', 'latitud 5.2°, longitud -52.8° (tierra)'], ['p-c3', 'latitud 40.4°, longitud -3.7° (tierra)']] as const) {
      try {
        await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: id, perfil: { puesto: 'Piloto', empresa: 'Astilleros del Sur', rubro: 'logística espacial', lugar, mercado: { sueldoReferencia: 6_000, origen: 'mismo-puesto', cantidad: 2 } }, ahoraMs: T0 });
      } catch (e) {
        console.log(modelo.informe()); // para ver qué contestó el modelo cuando no pasó la validación
        throw e;
      }
    }
    console.log(modelo.informe());
    const fichas = await personas.listar(mundoDe(UID));
    console.log('IDENTIDADES:', JSON.stringify(fichas.map((f) => ({ nombre: f.nombre, descripcion: f.descripcion, pretension: f.pretension, rasgos: f.rasgos }))));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(fichas).toHaveLength(3);
    expect(new Set(fichas.map((f) => f.nombre)).size).toBe(3);
    expect(fichas.every((f) => typeof f.pretension === 'number' && f.pretension >= 100 && f.pretension <= 500_000)).toBe(true);
  });

  it('bienvenida: RRHH recién nacido se presenta con sus palabras, sin inventar y sin recitar su personalidad', async () => {
    const modelo = new ModeloGrabado();
    const personas = new RepositorioDePersonasEnMemoria();
    const identidad = { clienteId: 'light-delay', mundoId: mundoDe(UID) };
    await proveedorDePersonas(personas, modelo, () => T0).alta({ identidad, personaId: 'p-1', perfil: { puesto: 'Ayudante', empresa: 'Astilleros del Sur', rubro: 'logística espacial', lugar: 'la base de lanzamiento de la empresa' }, trataCon: 'e-jugador', ahoraMs: T0 });
    const ficha = await personas.leer(mundoDe(UID), 'p-1');
    const r = await despertadorDelProveedor(personas, modelo, () => T0)
      .despertar({
      identidad,
      personaId: 'p-1',
      duenoId: duenoDeCharla,
      idempotencia: 'bienvenida-prueba',
      ahoraMs: T0,
      motivo: { tipo: 'bandeja', origen: 'sistema' },
      novedades: novedadesDeBienvenida('Astilleros del Sur', 'logística espacial'),
      rol: 'Ayudante',
      catalogo: [],
      instruccionesDelJuego: INSTRUCCIONES_DE_BIENVENIDA,
    })
      .catch((e: unknown) => {
        console.log(modelo.informe()); // qué contestó el modelo cuando no salió bien
        throw e;
      });
    console.log(modelo.informe());
    console.log('BIENVENIDA:', JSON.stringify({ nombre: ficha?.nombre, mensaje: r.mensaje?.texto }));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect((r.mensaje?.texto ?? '').length).toBeGreaterThan(40);
  });

  it('gerente despierto: escribe su parte con sus palabras y pide cuándo volver', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 24 * 3_600_000, hastaMs: T0 } };
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    const ahora = T0 + 1000;
    const aplicadas = await despertarGerentes({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(aplicadas).toBe(1);
    console.log('PARTE:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
  });

  it('bandeja: Tomás se despierta por lo que le llegó, ve el motivo y lo que dice o ajusta pasa el dominio', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const personas = new RepositorioDePersonasEnMemoria();
    await fichaDeTomas(personas, repo);
    const ficha = (await personas.leer(mundoDe(UID), G))!;
    let memoria = altaDeInteres(ficha.memoria, { id: 'i-area', clase: 'area', texto: 'Los pedidos nuevos de clientes y lo que hay que decidir con ellos.' }, T0);
    memoria = altaDeInteres(memoria, { id: 'i-nave', clase: 'propio', texto: 'Que la nave vuelva de la Luna.' }, T0);
    await personas.guardar(mundoDe(UID), { ...ficha, memoria });
    const ahora = T0 + 1000;
    const bandeja = new BandejaDeEventosEnMemoria();
    await bandeja.entregar(mundoDe(UID), {
      entradas: [{ eventoId: 'ev-1', personaId: G, empresaId: 'e-jugador', enMs: T0 - 5000, enrutadaEnMs: T0, tipo: 'pedido-nuevo', texto: 'Entró un pedido nuevo de Selene: repuestos para la base lunar.', interesIds: ['i-area'], motivo: 'Los pedidos nuevos de clientes y lo que hay que decidir con ellos.', via: 'clasificador', puntaje: 0.96 }],
      decisiones: [],
      enrutados: [],
    });
    const hechos = await despertarPorBandeja({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, bandeja, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    console.log('INTERESES DE TOMÁS:', interesesDe((await personas.leer(mundoDe(UID), G))!.memoria, ahora).map((i) => `${i.id} (${i.clase}): ${i.texto}`));
    console.log('LO QUE DIJO:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechos).toBe(1);
    expect(interesesDe((await personas.leer(mundoDe(UID), G))!.memoria, ahora).some((i) => i.id === 'i-area')).toBe(true); // los de área no se bajan
  });

  it('clasificador: el modelo escribe el interés de área de cada puesto y Decision 2 lo puntúa contra eventos distintos', async () => {
    const clave = process.env['GEMINI_API_KEY'] ?? '';
    const c = new ClasificadorDecision2(() => clave);
    const modelo = new ModeloGrabado();
    const personas = new RepositorioDePersonasEnMemoria();
    const proveedor = proveedorDePersonas(personas, modelo, () => T0);
    const puestos = ['Gerente de operaciones', 'RRHH', 'Piloto', 'Ayudante'];
    const intereses = [];
    for (const [i, puesto] of puestos.entries()) {
      const rol = { puesto, empresa: 'Astilleros del Plata', rubro: 'transporte orbital' };
      await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: 'm-area' }, personaId: `p-${i}`, nombre: `P${i}`, areas: [interesDeArea(puesto, rol.empresa)], rol, ahoraMs: T0 });
      const texto = interesesDe((await personas.leer('m-area', `p-${i}`))!.memoria, T0).find((x) => x.clase === 'area')!.texto;
      console.log(`AREA ${puesto}: ${texto}`);
      if (texto === interesDeArea(puesto, rol.empresa)) console.log(modelo.informe());
      expect(texto).not.toBe(interesDeArea(puesto, rol.empresa)); // la escribió el modelo, no cayó la plantilla
      intereses.push({ id: `c${i}`, personaId: `p-${i}`, clase: 'area' as const, texto, desdeMs: 0 });
    }
    const eventos = [
      { id: 'e1', empresaId: 'e-jugador', enMs: T0, tipo: 'pedido-nuevo', texto: 'Entró un pedido nuevo de Selene: repuestos para la base lunar.' },
      { id: 'e2', empresaId: 'e-jugador', enMs: T0, tipo: 'candidato-nuevo', texto: 'Llegó un candidato nuevo para el puesto de piloto.' },
      { id: 'e3', empresaId: 'e-jugador', enMs: T0, tipo: 'regreso-de-nave', texto: 'Regreso de nave: LN-CG-0001.' },
      { id: 'e4', empresaId: 'e-jugador', enMs: T0, tipo: 'pago-sueldos', texto: 'Pago sueldos.' },
    ];
    for (const evento of eventos) {
      const r = await c.clasificar({ evento, intereses });
      console.log(`PUNTAJES ${evento.tipo}:`, JSON.stringify(r.puntajes));
      expect(Object.keys(r.puntajes).sort()).toEqual(['c0', 'c1', 'c2', 'c3']);
      // El ayudante general (el primer miembro de una partida nueva) tiene que enterarse de los pedidos nuevos: si no, nadie se despierta.
      if (evento.tipo === 'pedido-nuevo' || evento.tipo === 'candidato-nuevo') expect(r.puntajes['c3'] ?? 0).toBeGreaterThanOrEqual(UMBRAL_DE_CLASIFICACION);
    }
  });

  it('informe: RRHH ve a un candidato sin informe y decide como persona si deja escrito el suyo; sin nombrar defectos', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (guardado.nucleo.mundo.personas as Record<string, unknown>)['p-c-av-1-1'] = { id: 'p-c-av-1-1', nombre: 'Valentina Paz', puesto: 'Piloto', empresaId: null, ubicacion: { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 }, candidatura: { avisoId: 'av-1', empresaId: 'e-jugador', sueldoPedido: 9_000 } };
    const rrhh = Object.values(guardado.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const personas = new RepositorioDePersonasEnMemoria();
    await proveedorDePersonas(personas, new ModeloGrabado(), () => T0).alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: rrhh.id, nombre: rrhh.nombre, trataCon: 'e-jugador', ahoraMs: T0 });
    const ahora = T0 + 1000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${rrhh.id}`, texto: 'Llegó una candidata para piloto. Contame qué te pareció.' }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria(), entrevistaDe: async () => 'Habló mucho de sí misma y casi nada del equipo.' });
    console.log(modelo.informe());
    const informe = nucleoDe(repo).mundo.personas['p-c-av-1-1']?.candidatura?.informe;
    console.log('INFORME GUARDADO:', JSON.stringify(informe));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    if (informe) expect(informe).not.toMatch(/vanidoso|temerario|rencoroso|desorganizado|impuntual|mentiroso/i);
  });

  it('despegue: el piloto le cuenta a su jefe con sus palabras que despegó, sin inventar carga ni cifras', async () => {
    const modelo = new ModeloGrabado();
    const personas = new RepositorioDePersonasEnMemoria();
    const identidad = { clienteId: 'light-delay', mundoId: mundoDe(UID) };
    await proveedorDePersonas(personas, modelo, () => T0).alta({ identidad, personaId: 'p-piloto', perfil: { puesto: 'Piloto', empresa: 'Astilleros del Sur', rubro: 'logística espacial', lugar: 'la base de lanzamiento de la empresa' }, trataCon: 'e-jugador', ahoraMs: T0 });
    const r = await despertadorDelProveedor(personas, modelo, () => T0)
      .despertar({
        identidad,
        personaId: 'p-piloto',
        duenoId: duenoDeCharla,
        idempotencia: 'despegue-prueba',
        ahoraMs: T0,
        motivo: { tipo: 'bandeja', origen: 'sistema' },
        novedades: novedadesDeDespegue(3 * MS_POR_DIA),
        rol: 'Piloto',
        catalogo: [],
        instruccionesDelJuego: INSTRUCCIONES_DE_DESPEGUE,
      })
      .catch((e: unknown) => {
        console.log(modelo.informe());
        throw e;
      });
    console.log(modelo.informe());
    console.log('DESPEGUE:', JSON.stringify(r.mensaje?.texto));
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect((r.mensaje?.texto ?? '').length).toBeGreaterThan(20);
  });
});
