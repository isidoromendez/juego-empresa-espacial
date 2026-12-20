import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { Pedido, NucleoGuardado } from '@light-delay/motor';
import type { EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { Despertador } from '../puertos/despertador.js';
import { ejecutarComando } from './ejecutarComando.js';
import { despertarGerentes } from './gerenteDespierta.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u1';
const G = 'p-orbital';

async function mundoConPedidoEsperando() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
  const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto', esperandoA: G };
  (g.nucleo.mundo as { pedidos?: unknown }).pedidos = { 'ped-x': pedido };
  return repo;
}
const pedidoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.pedidos!['ped-x']!;

function despertador(respuesta: (e: EntradaDeDespertar) => Partial<SalidaDeDespertar> | Error) {
  const entradas: EntradaDeDespertar[] = [];
  const d: Despertador = {
    despertar: (e) => {
      entradas.push(e);
      const r = respuesta(e);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve({ idempotencia: e.idempotencia, ...r });
    },
  };
  return { d, entradas };
}
const deps = (d: Despertador, cuota = new CuotaEnMemoria()) => ({ reloj: { ahora: () => new Date(T0) }, cuota, despertador: d });
const correr = (repo: RepositorioEnMemoria, d: Despertador, cuota?: CuotaEnMemoria) => despertarGerentes(deps(d, cuota), repo, huellaSha256, mundoDe(UID), T0);

describe('el gerente decide despertado', () => {
  it('lo despierta con el pedido, su puesto y el catálogo, y el motor aplica que acepte', async () => {
    const repo = await mundoConPedidoEsperando();
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    expect(await correr(repo, d)).toBe(1);
    expect(entradas[0]).toMatchObject({ personaId: G, duenoId: 'e-jugador', motivo: { tipo: 'cambio-en-su-area', origen: 'sistema' } });
    expect(entradas[0]!.rol).toMatch(/operaciones/i);
    expect(entradas[0]!.catalogo[0]).toMatchObject({ nombre: 'aceptar-pedido', estado: 'disponible' });
    expect(entradas[0]!.novedades[0]!.texto).toContain('ped-x');
    expect(pedidoDe(repo)).toMatchObject({ estado: 'en-curso', decididoPor: G });
    expect(pedidoDe(repo).esperandoA).toBeUndefined();
  });

  it('si pregunta, el pedido sigue abierto y la consulta al dueño lleva sus palabras', async () => {
    const repo = await mundoConPedidoEsperando();
    const { d } = despertador(() => ({ preguntaAlDueno: { pregunta: 'Es de Selene y paga bien, ¿lo tomo?' } }));
    expect(await correr(repo, d)).toBe(1);
    expect(pedidoDe(repo)).toMatchObject({ estado: 'abierto', consultadoA: G });
    expect(JSON.stringify(repo.mundos.get(mundoDe(UID))!.anexos)).toContain('Es de Selene y paga bien, ¿lo tomo?');
  });

  it('si no decide, o propone otra cosa, no cambia nada y sigue esperando', async () => {
    const repo = await mundoConPedidoEsperando();
    expect(await correr(repo, despertador(() => ({})).d)).toBe(0);
    expect(await correr(repo, despertador(() => ({ accion: { funcion: 'transferir-todo', argumentos: {} } })).d)).toBe(0);
    expect(await correr(repo, despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-otro' } } })).d)).toBe(0);
    expect(pedidoDe(repo)).toMatchObject({ estado: 'abierto', esperandoA: G });
  });

  it('si el despertar falla, no tira, no cambia nada y devuelve el cupo', async () => {
    const repo = await mundoConPedidoEsperando();
    const cuota = new CuotaEnMemoria();
    expect(await correr(repo, despertador(() => new Error('caído')).d, cuota)).toBe(0);
    expect(pedidoDe(repo).esperandoA).toBe(G);
  });

  it('no despierta a nadie si no hay pedidos esperando', async () => {
    const repo = await mundoConPedidoEsperando();
    (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.pedidos!['ped-x'] = { ...pedidoDe(repo), esperandoA: undefined } as Pedido;
    const { d, entradas } = despertador(() => ({}));
    expect(await correr(repo, d)).toBe(0);
    expect(entradas).toHaveLength(0);
  });

  describe('naves esperando en la Luna', () => {
    async function conNaveEsperando() {
      const repo = await mundoConPedidoEsperando();
      const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
      (g.nucleo.mundo as { pedidos?: unknown }).pedidos = {};
      const nave = Object.values(g.nucleo.mundo.activos).find((a) => a.empresaId === 'e-jugador')!;
      (g.nucleo.mundo.activos as Record<string, unknown>)[nave.id] = { ...nave, estado: 'en-luna', esperandoA: G };
      return { repo, activoId: nave.id };
    }
    const naveDe = (repo: RepositorioEnMemoria, id: string) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.activos[id]!;

    it('lo despierta con las opciones de la nave y el motor aplica que la mande de vuelta', async () => {
      const { repo, activoId } = await conNaveEsperando();
      const { d, entradas } = despertador(() => ({ accion: { funcion: 'mandar-de-vuelta', argumentos: { activoId } } }));
      expect(await correr(repo, d)).toBe(1);
      expect(entradas[0]!.catalogo.map((f) => f.nombre)).toEqual(['esperar-carga', 'mandar-de-vuelta']);
      expect(entradas[0]!.novedades[0]!.texto).toContain(activoId);
      expect(naveDe(repo, activoId).esperandoA).toBeUndefined();
      expect(JSON.stringify((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.agenda)).toContain('regreso-de-nave');
    });

    it('si decide esperar la nave sigue en la Luna, y si pregunta, la consulta lleva sus palabras', async () => {
      const a = await conNaveEsperando();
      expect(await correr(a.repo, despertador(() => ({ accion: { funcion: 'esperar-carga', argumentos: { activoId: a.activoId } } })).d)).toBe(1);
      expect(naveDe(a.repo, a.activoId)).toMatchObject({ estado: 'en-luna' });
      const b = await conNaveEsperando();
      expect(await correr(b.repo, despertador(() => ({ preguntaAlDueno: { pregunta: '¿Espero una carga o la mando vacía?' } })).d)).toBe(1);
      expect(JSON.stringify(b.repo.mundos.get(mundoDe(UID))!.anexos)).toContain('¿Espero una carga o la mando vacía?');
    });

    it('si no decide, o decide sobre otra nave, no cambia nada', async () => {
      const { repo, activoId } = await conNaveEsperando();
      expect(await correr(repo, despertador(() => ({})).d)).toBe(0);
      expect(await correr(repo, despertador(() => ({ accion: { funcion: 'mandar-de-vuelta', argumentos: { activoId: 'a-otra' } } })).d)).toBe(0);
      expect(naveDe(repo, activoId).esperandoA).toBe(G);
    });
  });

  it('a la hora del parte lo despierta con el motivo "despertador"; lo que escribe sale como novedad y agenda el próximo cuando él pide', async () => {
    const repo = await mundoConPedidoEsperando();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { pedidos?: unknown; despertadores?: unknown }).pedidos = {};
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 24 * 3_600_000, hastaMs: T0 } };
    const proximo = T0 + 12 * 3_600_000;
    const { d, entradas } = despertador(() => ({ mensaje: { para: 'e-jugador', texto: 'Todo tranquilo, jefe. Mañana les cuento más.' }, pideDespertarEnMs: proximo }));
    expect(await correr(repo, d)).toBe(1);
    expect(entradas[0]).toMatchObject({ personaId: G, motivo: { tipo: 'despertador', origen: 'sistema' } });
    expect(entradas[0]!.novedades[0]!.texto).toMatch(/parte/i);
    const guardado = repo.mundos.get(mundoDe(UID))!;
    expect(JSON.stringify(guardado.anexos)).toContain('Todo tranquilo, jefe.');
    const n = (guardado.guardado as NucleoGuardado).nucleo;
    expect(n.mundo.despertadores?.[G]).toBeUndefined();
    expect(n.agenda.find((e) => e.tipo === 'parte-del-miembro')!.en).toBe(proximo);
  });

  it('si no escribe nada el parte sigue pendiente y se vuelve a intentar', async () => {
    const repo = await mundoConPedidoEsperando();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { pedidos?: unknown; despertadores?: unknown }).pedidos = {};
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 24 * 3_600_000, hastaMs: T0 } };
    const { d } = despertador(() => ({}));
    expect(await correr(repo, d)).toBe(0);
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeDefined();
  });
  it('se acuerda por su cuenta: el despertador que se puso lo trae con su nota, ve los pedidos abiertos y puede aceptar uno sin que nadie se lo ofrezca', async () => {
    const repo = await mundoConPedidoEsperando();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const pedidos = g.nucleo.mundo.pedidos as Record<string, { esperandoA?: string }>;
    delete pedidos['ped-x']!.esperandoA; // nadie se lo ofrece: está abierto y nada más
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 3_600_000, hastaMs: T0, nota: 'Cuando aterrice la nave acepto lo de Selene.' } };
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    expect(await correr(repo, d)).toBe(1);
    expect(entradas[0]).toMatchObject({ personaId: G, motivo: { tipo: 'despertador' } });
    expect(entradas[0]!.novedades[0]!.texto).toContain('Cuando aterrice la nave acepto lo de Selene.');
    expect(entradas[0]!.novedades[0]!.texto).toContain('ped-x');
    expect(entradas[0]!.catalogo[0]).toMatchObject({ nombre: 'aceptar-pedido', estado: 'disponible' });
    expect(pedidoDe(repo)).toMatchObject({ estado: 'en-curso', decididoPor: G });
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeUndefined();
  });

  it('no acepta un pedido que no existe: el despertador sigue pendiente', async () => {
    const repo = await mundoConPedidoEsperando();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 3_600_000, hastaMs: T0 } };
    const { d } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-inventado' } } }));
    await correr(repo, d);
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeDefined();
  });
});
