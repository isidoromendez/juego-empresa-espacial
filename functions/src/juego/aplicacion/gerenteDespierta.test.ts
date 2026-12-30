import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { Pedido, NucleoGuardado } from '@light-delay/motor';
import { EntradaDeDespertar as ContratoDeEntrada } from '@light-delay/contrato';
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

async function mundoConPedidoAbierto() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
  const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' };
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

describe('el miembro despertado por su propio despertador (el parte)', () => {
  it('a la hora del parte lo despierta con el motivo "despertador"; lo que escribe sale como novedad y agenda el próximo cuando él pide', async () => {
    const repo = await mundoConPedidoAbierto();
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

  it('en su parte ve las mismas funciones que en la charla y puede publicar el aviso que el jefe le pidió', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { pedidos?: unknown; despertadores?: unknown }).pedidos = {};
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 600_000, hastaMs: T0, nota: 'El jefe pidió conseguir un piloto' } };
    const { d, entradas } = despertador(() => ({ mensaje: { para: 'e-jugador', texto: 'Publiqué el aviso.' }, accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } }));
    expect(await correr(repo, d)).toBe(1);
    expect(entradas[0]!.catalogo.map((f) => f.nombre)).toContain('publicar-aviso');
    expect(ContratoDeEntrada.safeParse(entradas[0]).success).toBe(true); // el proveedor real la rechaza si no cumple el contrato
    const n = (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;
    expect(Object.values(n.mundo.avisos ?? {}).map((a) => a.puesto)).toEqual(['Piloto']);
  });

  it('lo que escribe al despertarse también le llega al jefe en el chat del miembro, con la demora de señal', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { pedidos?: unknown; despertadores?: unknown }).pedidos = {};
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 600_000, hastaMs: T0, nota: 'Llamar al jefe y contarle cómo me fue' } };
    const { d } = despertador(() => ({ mensaje: { para: 'e-jugador', texto: 'Isi, te llamo como quedamos: ya vi los perfiles.' } }));
    expect(await correr(repo, d)).toBe(1);
    const guardado = repo.mundos.get(mundoDe(UID))!;
    const mensaje = guardado.anexos.find((a) => a.ruta?.includes(`/canales/c-${G}/mensajes/`));
    expect(mensaje).toBeDefined();
    expect(mensaje!.datos).toMatchObject({ de: 'persona', texto: 'Isi, te llamo como quedamos: ya vi los perfiles.', txMs: T0 });
    expect((mensaje!.datos as { rxMs: number }).rxMs).toBeGreaterThanOrEqual(T0);
    expect(JSON.stringify(guardado.salida ?? [])).toContain('mensaje-de-persona');
  });

  it('si se lo despierta y no tiene nada que hacer, el despertador se da por atendido (no se reintenta cada minuto)', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { pedidos?: unknown; despertadores?: unknown }).pedidos = {};
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 24 * 3_600_000, hastaMs: T0 } };
    const { d } = despertador(() => ({}));
    expect(await correr(repo, d)).toBe(1);
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeUndefined();
  });
  it('se acuerda por su cuenta: el despertador que se puso lo trae con su nota, ve los pedidos abiertos y puede aceptar uno sin que nadie se lo ofrezca', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 3_600_000, hastaMs: T0, nota: 'Cuando aterrice la nave acepto lo de Selene.' } };
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    expect(await correr(repo, d)).toBe(1);
    expect(entradas[0]).toMatchObject({ personaId: G, motivo: { tipo: 'despertador' } });
    expect(entradas[0]!.novedades[0]!.texto).toContain('Cuando aterrice la nave acepto lo de Selene.');
    expect(entradas[0]!.novedades[0]!.texto).toContain('ped-x');
    expect(entradas[0]!.catalogo.find((f) => f.nombre === 'aceptar-pedido')).toMatchObject({ estado: 'disponible' });
    expect(pedidoDe(repo)).toMatchObject({ estado: 'en-curso', decididoPor: G });
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeUndefined();
  });

  it('si se le sumaron tareas al despertador (no había lugar para otro), las ve todas juntas, cada una con la hora que había pedido', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 3_600_000, hastaMs: T0, nota: 'Mirar los informes.', tambien: [{ pedidaMs: T0 + 1_800_000, nota: 'Avisarle al jefe cómo viene.' }] } };
    const { d, entradas } = despertador(() => ({}));
    await correr(repo, d);
    const texto = entradas[0]!.novedades[0]!.texto;
    expect(texto).toContain('"Mirar los informes."');
    expect(texto).toContain('"Avisarle al jefe cómo viene." (la habías pedido para las');
    expect(texto).toContain('cada cosa');
  });

  it('no acepta un pedido que no existe: el despertador sigue pendiente', async () => {
    const repo = await mundoConPedidoAbierto();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    (g.nucleo.mundo as { despertadores?: unknown }).despertadores = { [G]: { empresaId: 'e-jugador', desdeMs: T0 - 3_600_000, hastaMs: T0 } };
    const { d } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-inventado' } } }));
    await correr(repo, d);
    expect(((repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo.despertadores ?? {})[G]).toBeDefined();
  });
});
