/**
 * Prompts contra Gemini real, con los mismos constructores y esquemas que usa la app. Cada caso imprime el prompt
 * y la respuesta, y falla si la respuesta no pasa el esquema o no sirve para lo que la app hace con ella.
 * Para agregar un caso: otro `it` acá, armado con el mismo código de la app (no copies prompts a mano).
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado } from '@light-delay/motor';
import { anotarHecho, historialDe } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../src/juego/adaptadores/huella/sha256.js';
import { CuotaEnMemoria } from '../src/juego/adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../src/juego/adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from '../src/juego/aplicacion/configuracion.js';
import { EsquemaLectura, FORMATO_LECTURA, sistemaDeLectura, usuarioParaLectura } from '../src/juego/aplicacion/contextoIA.js';
import { ejecutarComando } from '../src/juego/aplicacion/ejecutarComando.js';
import { leerMundo } from '../src/juego/aplicacion/lecturaDelMiembro.js';
import { despertadorDelProveedor } from '../src/entrada/despertadorDelProveedor.js';
import { despertarGerentes } from '../src/juego/aplicacion/gerenteDespierta.js';
import { RepositorioDePersonasEnMemoria } from '../src/personas/adaptadores/memoria/repositorioEnMemoria.js';
import { historialVacio, memoriaVacia } from '@light-delay/personas';
import { HAY_CLAVE, ModeloGrabado } from './registro.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u-prompts';
const G = 'p-orbital';
let n = 0;
const pedido = (cmd: unknown) => ({ idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)), versionApi: VERSION_API, cmd });
const correr = (repo: RepositorioEnMemoria, cmd: unknown, modelo: ModeloGrabado | undefined, ms = T0) =>
  ejecutarComando(UID, pedido(cmd), { reloj: { ahora: () => new Date(ms) }, repositorio: repo, huella: huellaSha256, modelo, cuota: new CuotaEnMemoria() });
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
  });

  it('chat: Tomás contesta por el proveedor y guarda lo que el dueño le pide como criterio', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const p = nucleoDe(repo).mundo.personas[G]!;
    const personas = new RepositorioDePersonasEnMemoria();
    await personas.guardar(mundoDe(UID), { personaId: G, nombre: p.nombre, estado: 'activa', creadaEnMs: T0, rasgos: p.rasgos, defectos: p.defectos, relaciones: p.relaciones, memoria: memoriaVacia(G), historial: historialVacio(G) });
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

  it('lectura semanal: la respuesta pasa el esquema y el motor puede aplicarla', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    let h = historialDe(guardado.nucleo.mundo, G);
    for (let i = 0; i < 5; i++) h = anotarHecho(h, { enMs: T0 + 1000 * (i + 1), clase: i === 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
    (guardado.nucleo.mundo as { historiales?: unknown }).historiales = { [G]: h };
    const ahora = T0 + 8 * MS_POR_DIA;

    // 1) Directo, para ver el error exacto de validación si lo hay.
    await modelo
      .generar({ tarea: 'lectura', sistema: sistemaDeLectura(), usuario: usuarioParaLectura(nucleoDe(repo), G), esquema: EsquemaLectura, limiteTokensSalida: 400, formatoJson: FORMATO_LECTURA })
      .catch(() => undefined);
    // 2) El camino real de la app.
    const hechas = await leerMundo({ reloj: { ahora: () => new Date(ahora) }, modelo, cuota: new CuotaEnMemoria() }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(hechas).toBe(1);
  });

  it('gerente despierto: decide un pedido con el catálogo y el motor aplica lo que propone', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const p = guardado.nucleo.mundo.personas[G]!;
    (guardado.nucleo.mundo as { pedidos?: unknown }).pedidos = {
      'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto', esperandoA: G },
    };
    const personas = new RepositorioDePersonasEnMemoria();
    await personas.guardar(mundoDe(UID), {
      personaId: G,
      nombre: p.nombre,
      estado: 'activa',
      creadaEnMs: T0,
      rasgos: p.rasgos,
      defectos: p.defectos,
      relaciones: p.relaciones,
      memoria: {
        ...memoriaVacia(G),
        datos: [{ id: 'c1', clase: 'criterio', texto: 'Aceptá solo los pedidos de hasta 60.000 créditos sin consultarme.', origen: 'dueno-en-chat', desdeMs: T0 }],
      },
      historial: historialVacio(G),
    });
    const ahora = T0 + 1000;
    const aplicadas = await despertarGerentes({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(aplicadas).toBe(1);
    // Con ese criterio y un pedido de 39.000 lo esperable es que acepte; lo que importa es que el motor lo aplicó sin romper nada.
    console.log('PEDIDO:', JSON.stringify(nucleoDe(repo).mundo.pedidos?.['ped-x']));
  });

  it('gerente despierto: decide qué hacer con una nave que espera en la Luna', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const p = guardado.nucleo.mundo.personas[G]!;
    const nave = Object.values(guardado.nucleo.mundo.activos).find((a) => a.empresaId === 'e-jugador')!;
    (guardado.nucleo.mundo.activos as Record<string, unknown>)[nave.id] = { ...nave, estado: 'en-luna', esperandoA: G };
    const personas = new RepositorioDePersonasEnMemoria();
    await personas.guardar(mundoDe(UID), { personaId: G, nombre: p.nombre, estado: 'activa', creadaEnMs: T0, rasgos: p.rasgos, defectos: p.defectos, relaciones: p.relaciones, memoria: memoriaVacia(G), historial: historialVacio(G) });
    const ahora = T0 + 1000;
    const aplicadas = await despertarGerentes({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(aplicadas).toBe(1);
  });

  it('gerente despierto: escribe su parte con sus palabras y pide cuándo volver', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const p = guardado.nucleo.mundo.personas[G]!;
    (guardado.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 24 * 3_600_000, hastaMs: T0 } };
    const personas = new RepositorioDePersonasEnMemoria();
    await personas.guardar(mundoDe(UID), { personaId: G, nombre: p.nombre, estado: 'activa', creadaEnMs: T0, rasgos: p.rasgos, defectos: p.defectos, relaciones: p.relaciones, memoria: memoriaVacia(G), historial: historialVacio(G) });
    const ahora = T0 + 1000;
    const aplicadas = await despertarGerentes({ reloj: { ahora: () => new Date(ahora) }, cuota: new CuotaEnMemoria(), despertador: despertadorDelProveedor(personas, modelo, () => ahora) }, repo, huellaSha256, mundoDe(UID), ahora);
    console.log(modelo.informe());
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(aplicadas).toBe(1);
    console.log('PARTE:', JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos));
  });

  it('informe: Marina cuenta lo que vio del candidato con sus palabras y sin nombrar defectos', async () => {
    const modelo = new ModeloGrabado();
    const repo = new RepositorioEnMemoria();
    await correr(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }, undefined);
    await correr(repo, { tipo: 'publicarAviso', puesto: 'Piloto' }, undefined);
    await correr(repo, { tipo: 'abrirSesion' }, undefined, T0 + 48 * 3_600_000);
    const candidato = Object.values(nucleoDe(repo).mundo.personas).find((p) => p.candidatura)!;
    const personas = new RepositorioDePersonasEnMemoria();
    const marina = nucleoDe(repo).mundo.personas['p-rrhh']!;
    await personas.guardar(mundoDe(UID), { personaId: 'p-rrhh', nombre: marina.nombre, estado: 'activa', creadaEnMs: T0, rasgos: marina.rasgos, defectos: marina.defectos, relaciones: marina.relaciones, memoria: memoriaVacia('p-rrhh'), historial: historialVacio('p-rrhh') });
    const ahora = T0 + 49 * 3_600_000;
    const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
    const r = await ejecutarComando(UID, pedido({ tipo: 'pedirInforme', candidatoId: candidato.id }), { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria(), entrevistaDe: async () => 'Habló mucho de sí mismo y casi nada del equipo.' });
    console.log(modelo.informe());
    expect(r).toMatchObject({ tipo: 'informe' });
    expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
    expect(modelo.llamadas.length).toBe(1); // la escribió Marina, no la plantilla
    expect((r as { texto: string }).texto).not.toMatch(/vanidoso|temerario|rencoroso|desorganizado|impuntual|mentiroso/i);
  });
});
