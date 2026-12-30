import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { agendarDespertadorPropio, type NucleoGuardado } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { AdministracionEnMemoria } from '../adaptadores/memoria/administracionEnMemoria.js';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import type { FichasParaAdministracion } from '../puertos/administracion.js';
import { consultarAdministracion, type QuienConsulta } from './administracion.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-25T12:00:00Z');
const UID = 'u1';
const ADMIN: QuienConsulta = { uid: 'admin-1', email: 'Isidoro@Ejemplo.com' };

async function mundo() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  return repo;
}
const deps = (repo: RepositorioEnMemoria, admin: AdministracionEnMemoria, bandeja?: BandejaDeEventosEnMemoria) => ({ reloj: { ahora: () => new Date(T0) }, repositorio: repo, administracion: admin, ...(bandeja ? { bandeja } : {}) });
const codigoDe = async (p: Promise<unknown>) => p.then(() => 'ok', (e: { codigo?: string }) => e.codigo);

describe('la consulta de administración', () => {
  it('sin ingresar no contesta', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), { ...ADMIN, uid: undefined }, { tipo: 'mundos' }))).toBe('no-autenticado');
  });

  it('niega a quien no está en la lista (aunque su mail sea el de un administrador) y lo registra; a quien está lo deja pasar con cualquier forma de ingreso', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    const repo = await mundo();
    expect(await codigoDe(consultarAdministracion(deps(repo, admin), { ...ADMIN, uid: 'otro' }, { tipo: 'mundos' }))).toBe('no-permitido');
    expect(admin.registro.map((r) => r.permitida)).toEqual([false]);
    // Entre con Google, con correo o como sea: lo que vale es el uid.
    expect((await consultarAdministracion(deps(repo, admin), { uid: 'admin-1', email: undefined }, { tipo: 'mundos' })).tipo).toBe('mundos');
  });

  it('al administrador le da la lista de mundos y registra la consulta', async () => {
    const admin = new AdministracionEnMemoria(['admin-1'], [{ mundoId: 'm-1', proximoEventoMs: T0 + 1000 }]);
    const r = await consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'mundos' });
    expect(r).toEqual({ tipo: 'mundos', mundos: [{ mundoId: 'm-1', proximoEventoMs: T0 + 1000 }] });
    expect(admin.registro).toEqual([{ enMs: T0, email: 'isidoro@ejemplo.com', uid: 'admin-1', consulta: { tipo: 'mundos' }, permitida: true }]);
  });

  it('en la lista de mundos agrega el mail del dueño si se sabe, y sigue andando si no se puede averiguar', async () => {
    const admin = new AdministracionEnMemoria(['admin-1'], [{ mundoId: 'm-ana', proximoEventoMs: T0 }, { mundoId: 'm-beto' }]);
    const con = await consultarAdministracion({ ...deps(await mundo(), admin), correos: async () => ({ ana: 'ana@ejemplo.com' }) }, ADMIN, { tipo: 'mundos' });
    expect(con).toEqual({ tipo: 'mundos', mundos: [{ mundoId: 'm-ana', proximoEventoMs: T0, correo: 'ana@ejemplo.com' }, { mundoId: 'm-beto' }] });
    const falla = await consultarAdministracion({ ...deps(await mundo(), admin), correos: async () => { throw new Error('auth caído'); } }, ADMIN, { tipo: 'mundos' });
    expect(falla).toEqual({ tipo: 'mundos', mundos: [{ mundoId: 'm-ana', proximoEventoMs: T0 }, { mundoId: 'm-beto' }] });
  });

  it('en Empresas muestra la caja verdadera del proveedor de organizaciones, no la vieja del núcleo guardado', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    const r = await consultarAdministracion({ ...deps(await mundo(), admin), cajas: async () => ({ 'e-jugador': 123_456 }) }, ADMIN, { tipo: 'mundo', mundoId: mundoDe(UID) });
    if (r.tipo !== 'mundo') throw new Error('tenía que ser del mundo');
    const filas = r.secciones.find((x) => x.titulo === 'Empresas')!.filas;
    expect(filas.find((f) => f.etiqueta?.includes('e-jugador'))!.valor).toContain('caja 123456');
  });

  it('de un mundo muestra a sus miembros con los despertadores que tienen pendientes y las tareas sumadas; los candidatos no aparecen', async () => {
    const repo = await mundo();
    const g = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
    const primero = Object.values(g.nucleo.mundo.personas).find((p) => p.id === 'p-1')!;
    const uno = agendarDespertadorPropio(g.nucleo, primero.id, 'e-jugador', T0 + 3_600_000, T0, T0, 'Mirar los informes');
    const dos = agendarDespertadorPropio(uno.nucleo, primero.id, 'e-jugador', T0 + 3_700_000, T0, T0, 'Avisarle al jefe');
    (g as { nucleo: unknown }).nucleo = dos.nucleo;
    const bandeja = new BandejaDeEventosEnMemoria();
    const admin = new AdministracionEnMemoria(['admin-1']);
    const r = await consultarAdministracion(deps(repo, admin, bandeja), ADMIN, { tipo: 'mundo', mundoId: mundoDe(UID) });
    if (r.tipo !== 'mundo') throw new Error('tenía que ser del mundo');
    expect(r.ahoraMs).toBe(T0);
    const suyo = r.miembros.find((m) => m.id === primero.id)!;
    expect(suyo.despertadoresPendientes).toHaveLength(1);
    expect(suyo.despertadoresPendientes[0]).toMatchObject({ enMs: T0 + 3_600_000, nota: 'Mirar los informes', tambien: [{ pedidaMs: T0 + 3_700_000, nota: 'Avisarle al jefe' }] });
    expect(suyo.entradasSinVer).toBe(false);
  });

  it('un mundo que no existe, o una consulta inválida, dan error (después de registrar)', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'mundo', mundoId: 'm-no-existe' }))).toBe('sin-partida');
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'borrar' }))).toBe('pedido-invalido');
    expect(admin.registro).toHaveLength(2);
  });

  it('del mundo da el resumen (empresas, pedidos, agenda) y de un miembro la ficha: datos de base, la ficha del proveedor, la charla y los datos crudos', async () => {
    const repo = await mundo();
    const admin = new AdministracionEnMemoria(['admin-1']);
    const nucleo = (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;
    const miembro = Object.values(nucleo.mundo.personas).find((p) => p.empresaId)!;
    admin.mensajes[`${mundoDe(UID)}/c-${miembro.id}`] = [{ de: 'persona', texto: 'Te llamo en un rato', txMs: T0, rxMs: T0 + 1000 }];
    const fichas: FichasParaAdministracion = {
      secciones: async () => [{ titulo: 'Memoria (1 datos)', filas: [{ valor: 'prefiere lo seguro' }] }],
      eliminarMundo: async () => undefined,
    };
    const d = { ...deps(repo, admin), fichas };
    const m = await consultarAdministracion(d, ADMIN, { tipo: 'mundo', mundoId: mundoDe(UID) });
    if (m.tipo !== 'mundo') throw new Error('mundo');
    expect(m.secciones.map((x) => x.titulo)).toEqual(expect.arrayContaining(['Mundo', 'Empresas', 'Pedidos y activos']));
    const f = await consultarAdministracion(d, ADMIN, { tipo: 'miembro', mundoId: mundoDe(UID), personaId: miembro.id });
    if (f.tipo !== 'miembro') throw new Error('miembro');
    const titulos = f.secciones.map((x) => x.titulo);
    expect(titulos[0]).toBe('Datos de base');
    expect(titulos).toContain('Memoria (1 datos)');
    expect(titulos.some((t) => t.startsWith('Charla con el jefe'))).toBe(true);
    const crudos = f.secciones.find((x) => x.titulo.startsWith('Datos crudos'))!;
    expect(crudos.filas[0]!.valor).toContain(`"id": "${miembro.id}"`);
    expect(f.secciones.flatMap((x) => x.filas).some((x) => x.valor === 'Te llamo en un rato')).toBe(true);
  });

  it('del detalle del mundo da el reloj, la agenda, las bandejas, cada parte del mundo en crudo y lo del dueño y su IA, y marca un evento vencido', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    const repo = await mundo();
    const bandeja = new BandejaDeEventosEnMemoria();
    await bandeja.anotarMotivoSinDespertar(mundoDe(UID), 'p-1', 'No se lo despierta: cupo', T0);
    const r = await consultarAdministracion({ ...deps(repo, admin, bandeja), iaDelDueno: async (uid, dia) => [{ etiqueta: 'Dueño (uid)', valor: uid }, { etiqueta: 'Día', valor: dia }] }, ADMIN, { tipo: 'detalle', mundoId: mundoDe(UID) });
    if (r.tipo !== 'detalle') throw new Error('se esperaba el detalle');
    const todo = JSON.stringify(r.secciones);
    expect(r.secciones.map((x) => x.titulo)).toEqual(['Reloj y agenda', 'Bandejas y despertares', 'Partes del mundo (JSON)', 'Dueño e IA']);
    expect(todo).toContain('Próximo evento de la agenda');
    expect(todo).toContain('mundo.empresas');
    expect(todo).toContain('mundo.personas');
    expect(todo).toContain('Día');
    expect(todo).toContain('2026-12-25');
  });

  it('del detalle sigue andando si la IA del dueño no se puede leer', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    const r = await consultarAdministracion({ ...deps(await mundo(), admin), iaDelDueno: async () => { throw new Error('sin permiso'); } }, ADMIN, { tipo: 'detalle', mundoId: mundoDe(UID) });
    expect(JSON.stringify(r)).toContain('No se pudo leer: sin permiso');
  });

  it('eliminar un mundo exige escribir su id; con la confirmación borra el mundo y lo del proveedor, y queda registrado', async () => {
    const admin = new AdministracionEnMemoria(['admin-1']);
    const borradosDelProveedor: string[] = [];
    const d = { ...deps(await mundo(), admin), fichas: { secciones: async () => undefined, eliminarMundo: async (m: string) => void borradosDelProveedor.push(m) } };
    expect(await codigoDe(consultarAdministracion(d, ADMIN, { tipo: 'eliminar-mundo', mundoId: 'm-1', confirmacion: 'otro' }))).toBe('pedido-invalido');
    expect(admin.eliminados).toEqual([]);
    expect(await consultarAdministracion(d, ADMIN, { tipo: 'eliminar-mundo', mundoId: 'm-1', confirmacion: 'm-1' })).toEqual({ tipo: 'mundo-eliminado', mundoId: 'm-1' });
    expect(admin.eliminados).toEqual(['m-1']);
    expect(borradosDelProveedor).toEqual(['m-1']);
    expect(admin.registro.at(-1)).toMatchObject({ permitida: true, consulta: { tipo: 'eliminar-mundo', mundoId: 'm-1' } });
  });

  it('a quien no es administrador no le elimina nada', async () => {
    const admin = new AdministracionEnMemoria([]);
    expect(await codigoDe(consultarAdministracion(deps(await mundo(), admin), ADMIN, { tipo: 'eliminar-mundo', mundoId: 'm-1', confirmacion: 'm-1' }))).toBe('no-permitido');
    expect(admin.eliminados).toEqual([]);
  });
});
