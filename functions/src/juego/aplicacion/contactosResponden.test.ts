import type { EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { contactosSimulados, escribirAlContactoDespierto, type NucleoGuardado, type Pedido } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { Despertador } from '../puertos/despertador.js';
import { FUNCION_FIJAR_PAGO, contactosConIniciativa, contactosResponden } from './contactosResponden.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const HORA = 3_600_000;
const UID = 'u1';
const M = mundoDe(UID);
const MIEMBRO = 'p-orbital';
const CONTACTO = 'p-selene';

async function mundoConPedido() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  const n = nucleoDe(repo);
  const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * HORA, estado: 'abierto' };
  (n.mundo as { pedidos?: unknown }).pedidos = { 'ped-x': pedido };
  return repo;
}
const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(M)!.guardado as NucleoGuardado).nucleo;
const escribir = (repo: RepositorioEnMemoria, texto: string) => {
  const n = nucleoDe(repo);
  const r = escribirAlContactoDespierto(n, 'e-jugador', MIEMBRO, CONTACTO, texto, T0);
  expect(r.aplicada, r.motivo).toBe(true);
  (repo.mundos.get(M)!.guardado as NucleoGuardado).nucleo = r.nucleo as never;
  return r.nucleo;
};
function despertador(respuesta: Partial<SalidaDeDespertar> | Error) {
  const entradas: EntradaDeDespertar[] = [];
  const d: Despertador = {
    despertar: (e) => {
      entradas.push(e);
      return respuesta instanceof Error ? Promise.reject(respuesta) : Promise.resolve({ idempotencia: e.idempotencia, ...respuesta });
    },
  };
  return { d, entradas };
}
const deps = (d: Despertador, cuota = new CuotaEnMemoria()) => ({ reloj: { ahora: () => new Date(T0) }, cuota, despertador: d });
const pasada = (repo: RepositorioEnMemoria, d: Despertador, ahora: number) => contactosResponden(deps(d), repo, huellaSha256, M, ahora);

describe('el miembro le escribe a un contacto y el contacto contesta como es', () => {
  it('el contacto lee el mensaje como dato de un tercero, contesta, cambia el pago si quiere y el miembro se entera por su despertador', async () => {
    const repo = await mundoConPedido();
    const n = escribir(repo, 'Con 39.000 no cierra el vuelo: ¿podés pagar 48.000?');
    const llega = n.mundo.mensajesAContactos![0]!.llegaMs;
    const { d, entradas } = despertador({ mensaje: { para: MIEMBRO, texto: 'Llegamos a 45.000, no más.' }, accion: { funcion: FUNCION_FIJAR_PAGO, argumentos: { pedidoId: 'ped-x', pago: 45_000 } } });
    expect(await pasada(repo, d, llega)).toBe(1);
    expect(entradas[0]).toMatchObject({ personaId: CONTACTO, motivo: { origen: 'tercero' } });
    expect(entradas[0]!.novedades.some((x) => x.origen === 'tercero' && x.texto.includes('48.000'))).toBe(true);
    expect(entradas[0]!.novedades[0]!.texto).toContain('ped-x');
    expect(entradas[0]!.catalogo.map((f) => f.nombre)).toEqual([FUNCION_FIJAR_PAGO]);
    const despues = nucleoDe(repo);
    expect(despues.mundo.mensajesAContactos ?? []).toHaveLength(0);
    expect(despues.mundo.pedidos!['ped-x']).toMatchObject({ pago: 45_000, cambiosDePago: 1 });
    // El miembro tiene un despertador propio con lo que le contestaron.
    const propio = despues.agenda.find((e) => e.tipo === 'parte-del-miembro');
    expect(String((propio?.datos as { nota?: string }).nota)).toContain('te contestó');
    // La charla queda en un canal que el dueño puede leer.
    const ruta = (repo.mundos.get(M)!.anexos as { ruta?: string }[]).map((a) => a.ruta ?? '').filter((r) => r.includes('/canales/conv-'));
    expect(ruta.length).toBeGreaterThanOrEqual(3);
  });

  it('si el contacto dice que no y no cambia nada, el pago queda igual', async () => {
    const repo = await mundoConPedido();
    const llega = escribir(repo, '¿Me pagás el doble?').mundo.mensajesAContactos![0]!.llegaMs;
    const { d } = despertador({ mensaje: { para: MIEMBRO, texto: 'No, el doble no.' } });
    expect(await pasada(repo, d, llega)).toBe(1);
    expect(nucleoDe(repo).mundo.pedidos!['ped-x']!.pago).toBe(39_000);
  });

  it('el motor valida: un pedido que no es del contacto o un pago absurdo no cambian nada', async () => {
    const repo = await mundoConPedido();
    const llega = escribir(repo, 'Probemos').mundo.mensajesAContactos![0]!.llegaMs;
    const { d } = despertador({ mensaje: { para: MIEMBRO, texto: 'Dale.' }, accion: { funcion: FUNCION_FIJAR_PAGO, argumentos: { pedidoId: 'ped-x', pago: 9_999_999_999 } } });
    await pasada(repo, d, llega);
    expect(nucleoDe(repo).mundo.pedidos!['ped-x']!.pago).toBe(39_000);
  });

  it('un mensaje que todavía no llegó (la señal tarda) no se contesta', async () => {
    const repo = await mundoConPedido();
    const llega = escribir(repo, 'Hola').mundo.mensajesAContactos![0]!.llegaMs;
    const { d, entradas } = despertador({});
    expect(await pasada(repo, d, llega - 1)).toBe(0);
    expect(entradas).toHaveLength(0);
    expect(nucleoDe(repo).mundo.mensajesAContactos).toHaveLength(1);
  });

  it('si la IA falla, el mensaje sigue esperando para la próxima pasada', async () => {
    const repo = await mundoConPedido();
    const llega = escribir(repo, 'Hola').mundo.mensajesAContactos![0]!.llegaMs;
    const { d } = despertador(new Error('sin IA'));
    expect(await pasada(repo, d, llega)).toBe(0);
    expect(nucleoDe(repo).mundo.mensajesAContactos).toHaveLength(1);
  });

  it('solo se le escribe a contactos de organizaciones simuladas, y por la empresa a la que pertenece quien escribe', async () => {
    const repo = await mundoConPedido();
    const n = nucleoDe(repo);
    expect(escribirAlContactoDespierto(n, 'e-jugador', MIEMBRO, MIEMBRO, 'hola', T0).aplicada).toBe(false);
    expect(escribirAlContactoDespierto(n, 'e-selene', MIEMBRO, CONTACTO, 'hola', T0).aplicada).toBe(false);
    expect(escribirAlContactoDespierto(n, 'e-jugador', MIEMBRO, CONTACTO, '   ', T0).aplicada).toBe(false);
  });
});

describe('los contactos se despiertan solos y hablan con otros contactos', () => {
  it('se les sortea un primer despertar, deciden a quién escribirle, el otro contesta y el primero se entera en su próximo despertar', async () => {
    const repo = await mundoConPedido();
    const n0 = nucleoDe(repo);
    (n0.mundo.personas as Record<string, unknown>)['p-otro'] = { ...n0.mundo.personas[CONTACTO]!, id: 'p-otro', nombre: 'Otro Contacto' };
    const contactos = contactosSimulados(n0);
    expect(contactos.length).toBeGreaterThanOrEqual(2);
    const [a, b] = [contactos[0]!, contactos[1]!];
    // Primera pasada: se siembran los despertares y todavía no le toca a nadie.
    const sinIA = despertador({});
    expect(await contactosConIniciativa(deps(sinIA.d), repo, huellaSha256, M, T0)).toBe(0);
    const iniciativas = nucleoDe(repo).mundo.iniciativaDeContactos!;
    expect(Object.keys(iniciativas).length).toBe(contactos.length);
    const tocaA = iniciativas[a.id]!.proximoMs;
    expect(tocaA).toBeGreaterThan(T0);
    // Llega la hora de A: decide escribirle a B y pide volver en dos días.
    const ahora = tocaA;
    const escribe = despertador({ accion: { funcion: 'escribir-al-contacto', argumentos: { contactoId: b.id, texto: 'Hola, ¿tenés lugar en tu próximo vuelo?' } }, pideDespertarEnMs: ahora + 2 * 24 * HORA });
    await contactosConIniciativa(deps(escribe.d), repo, huellaSha256, M, ahora);
    const entradaA = escribe.entradas.find((e) => e.personaId === a.id)!;
    expect(entradaA.novedades[0]!.texto).toContain(b.id);
    const n1 = nucleoDe(repo);
    const msg = n1.mundo.mensajesAContactos!.find((m) => m.deId === a.id && m.aId === b.id);
    expect(msg).toBeDefined();
    expect(n1.mundo.iniciativaDeContactos![a.id]!.proximoMs).toBe(ahora + 2 * 24 * HORA);
    // B lo recibe y contesta.
    const contesta = despertador({ mensaje: { para: a.id, texto: 'Sí, sobra lugar el jueves.' } });
    await contactosResponden(deps(contesta.d), repo, huellaSha256, M, msg!.llegaMs);
    expect(contesta.entradas[0]).toMatchObject({ personaId: b.id });
    const n2 = nucleoDe(repo);
    expect(n2.mundo.mensajesAContactos ?? []).toHaveLength(0);
    // A tiene la respuesta anotada para su próximo despertar, que se adelantó.
    expect(n2.mundo.iniciativaDeContactos![a.id]!.notas[0]).toContain('te contestó');
    expect(n2.mundo.iniciativaDeContactos![a.id]!.proximoMs).toBeLessThan(ahora + 2 * 24 * HORA);
    // La charla queda en un canal privado que el dueño puede leer.
    const rutas = (repo.mundos.get(M)!.anexos as { ruta?: string }[]).map((x) => x.ruta ?? '');
    expect(rutas.some((r) => r.includes(`/canales/conv-${a.id}-${b.id}`))).toBe(true);
  });

  it('si no pide cuándo volver, vuelve a los 3 días, y nunca antes de las 6 horas', async () => {
    const repo = await mundoConPedido();
    await contactosConIniciativa(deps(despertador({}).d), repo, huellaSha256, M, T0);
    const a = contactosSimulados(nucleoDe(repo))[0]!;
    const toca = nucleoDe(repo).mundo.iniciativaDeContactos![a.id]!.proximoMs;
    await contactosConIniciativa(deps(despertador({}).d), repo, huellaSha256, M, toca);
    expect(nucleoDe(repo).mundo.iniciativaDeContactos![a.id]!.proximoMs).toBe(toca + 3 * 24 * HORA);
    const toca2 = toca + 3 * 24 * HORA;
    await contactosConIniciativa(deps(despertador({ pideDespertarEnMs: toca2 + 1000 }).d), repo, huellaSha256, M, toca2);
    expect(nucleoDe(repo).mundo.iniciativaDeContactos![a.id]!.proximoMs).toBe(toca2 + 6 * HORA);
  });
});
