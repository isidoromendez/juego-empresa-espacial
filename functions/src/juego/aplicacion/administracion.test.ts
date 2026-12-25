import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { agendarDespertadorPropio, type NucleoGuardado } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { AdministracionEnMemoria } from '../adaptadores/memoria/administracionEnMemoria.js';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { consultarAdministracion, type QuienConsulta } from './administracion.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-25T12:00:00Z');
const UID = 'u1';
const ADMIN: QuienConsulta = { uid: 'admin-1', email: 'Isidoro@Ejemplo.com', emailVerificado: true, proveedor: 'google.com' };

async function mundo() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  return repo;
}
const deps = (repo: RepositorioEnMemoria, admin: AdministracionEnMemoria, bandeja?: BandejaDeEventosEnMemoria) => ({ reloj: { ahora: () => new Date(T0) }, repositorio: repo, administracion: admin, ...(bandeja ? { bandeja } : {}) });
const codigoDe = async (p: Promise<unknown>) => p.then(() => 'ok', (e: { codigo?: string }) => e.codigo);

describe('la consulta de administración', () => {
  it('sin ingresar no contesta', async () => {
    const admin = new AdministracionEnMemoria(['isidoro@ejemplo.com']);
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), { ...ADMIN, uid: undefined }, { tipo: 'mundos' }))).toBe('no-autenticado');
  });

  it('niega a quien no está en la lista, a quien no verificó el mail y a quien no ingresó con Google, y lo registra', async () => {
    const admin = new AdministracionEnMemoria(['isidoro@ejemplo.com']);
    const repo = await mundo();
    expect(await codigoDe(consultarAdministracion(deps(repo, admin), { ...ADMIN, email: 'otro@ejemplo.com' }, { tipo: 'mundos' }))).toBe('no-permitido');
    expect(await codigoDe(consultarAdministracion(deps(repo, admin), { ...ADMIN, emailVerificado: false }, { tipo: 'mundos' }))).toBe('no-permitido');
    expect(await codigoDe(consultarAdministracion(deps(repo, admin), { ...ADMIN, proveedor: 'password' }, { tipo: 'mundos' }))).toBe('no-permitido');
    expect(admin.registro.map((r) => r.permitida)).toEqual([false, false, false]);
  });

  it('al administrador (el mail se compara en minúsculas) le da la lista de mundos y registra la consulta', async () => {
    const admin = new AdministracionEnMemoria(['isidoro@ejemplo.com'], [{ mundoId: 'm-1', proximoEventoMs: T0 + 1000 }]);
    const r = await consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'mundos' });
    expect(r).toEqual({ tipo: 'mundos', mundos: [{ mundoId: 'm-1', proximoEventoMs: T0 + 1000 }] });
    expect(admin.registro).toEqual([{ enMs: T0, email: 'isidoro@ejemplo.com', uid: 'admin-1', consulta: { tipo: 'mundos' }, permitida: true }]);
  });

  it('de un mundo muestra a sus miembros con los despertadores que tienen pendientes y las tareas sumadas; los candidatos no aparecen', async () => {
    const repo = await mundo();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const primero = Object.values(g.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const uno = agendarDespertadorPropio(g.nucleo, primero.id, 'e-jugador', T0 + 3_600_000, T0, T0, 'Mirar los informes');
    const dos = agendarDespertadorPropio(uno.nucleo, primero.id, 'e-jugador', T0 + 3_700_000, T0, T0, 'Avisarle al jefe');
    (g as { nucleo: unknown }).nucleo = dos.nucleo;
    const bandeja = new BandejaDeEventosEnMemoria();
    const admin = new AdministracionEnMemoria(['isidoro@ejemplo.com']);
    const r = await consultarAdministracion(deps(repo, admin, bandeja), ADMIN, { tipo: 'miembros', mundoId: mundoDe(UID) });
    if (r.tipo !== 'miembros') throw new Error('tenía que ser de miembros');
    expect(r.ahoraMs).toBe(T0);
    const suyo = r.miembros.find((m) => m.id === primero.id)!;
    expect(suyo.despertadoresPendientes).toHaveLength(1);
    expect(suyo.despertadoresPendientes[0]).toMatchObject({ enMs: T0 + 3_600_000, nota: 'Mirar los informes', tambien: [{ pedidaMs: T0 + 3_700_000, nota: 'Avisarle al jefe' }] });
    expect(suyo.entradasSinVer).toBe(false);
  });

  it('un mundo que no existe, o una consulta inválida, dan error (después de registrar)', async () => {
    const admin = new AdministracionEnMemoria(['isidoro@ejemplo.com']);
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'miembros', mundoId: 'm-no-existe' }))).toBe('sin-partida');
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'borrar' }))).toBe('pedido-invalido');
    expect(admin.registro).toHaveLength(2);
  });
});
