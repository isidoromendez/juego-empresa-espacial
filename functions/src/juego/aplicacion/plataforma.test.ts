import { describe, expect, it } from 'vitest';
import { AdministracionEnMemoria } from '../adaptadores/memoria/administracionEnMemoria.js';
import { PlataformaEnMemoria } from '../adaptadores/memoria/plataformaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { MAX_FALLIDOS_POR_HORA } from '@light-delay/contrato';
import { consultarAdministracion, INGRESO_RECIENTE_SEG, type QuienConsulta } from './administracion.js';

const T0 = Date.parse('2026-12-30T21:00:00Z');
const CLAVE = 'clave-de-prueba-larga';
const ADMIN = (ingresoEnSeg: number): QuienConsulta => ({ uid: 'admin-1', email: 'a@b.c', ingresoEnSeg });
const FRESCO = T0 / 1000 - 10;

function armar(ahora = T0) {
  const plataforma = new PlataformaEnMemoria();
  const admin = new AdministracionEnMemoria(['admin-1'], [{ mundoId: 'm-1', proximoEventoMs: T0 - 1000 }, { mundoId: 'm-2', proximoEventoMs: T0 + 10_000_000 }]);
  const deps = (reloj = ahora) => ({ reloj: { ahora: () => new Date(reloj) }, repositorio: new RepositorioEnMemoria(), administracion: admin, plataforma, claveDeReanudacion: () => CLAVE });
  return { plataforma, admin, deps };
}
const codigoDe = async (p: Promise<unknown>) => p.then(() => 'ok', (e: { codigo?: string }) => e.codigo);

describe('el interruptor de la plataforma', () => {
  it('detener es fácil: un administrador la detiene y el estado lo muestra con cuántos mundos hay', async () => {
    const { plataforma, deps } = armar();
    const r = await consultarAdministracion(deps(), ADMIN(0), { tipo: 'plataforma-detener' });
    if (r.tipo !== 'plataforma') throw new Error('tenía que ser de la plataforma');
    expect(r.estado).toBe('detenida');
    expect(plataforma.estado).toMatchObject({ estado: 'detenida', detenidaEnMs: T0, detenidaPor: 'admin-1' });
    const filas = r.secciones[0]!.filas;
    expect(filas.find((f) => f.etiqueta === 'Mundos')!.valor).toContain('2');
  });

  it('detener dos veces no cambia el momento en que se detuvo', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(0), { tipo: 'plataforma-detener' });
    await consultarAdministracion(deps(T0 + 60_000), ADMIN(0), { tipo: 'plataforma-detener' });
    expect(plataforma.estado.detenidaEnMs).toBe(T0);
  });

  it('quien no es administrador no puede ni mirar, ni detener, ni reanudar', async () => {
    const { plataforma, deps } = armar();
    for (const consulta of [{ tipo: 'plataforma' }, { tipo: 'plataforma-detener' }, { tipo: 'plataforma-reanudar', clave: CLAVE }]) {
      expect(await codigoDe(consultarAdministracion(deps(), { uid: 'otro', email: 'x@y.z', ingresoEnSeg: FRESCO }, consulta))).toBe('no-permitido');
    }
    expect(plataforma.estado.estado).toBe('activa');
  });

  it('reanudar con la clave y un ingreso reciente la pone en marcha y suma la pausa, para que los mundos sigan donde estaban', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    const DOS_DIAS = 2 * 86_400_000;
    const r = await consultarAdministracion(deps(T0 + DOS_DIAS), ADMIN((T0 + DOS_DIAS) / 1000 - 10), { tipo: 'plataforma-reanudar', clave: CLAVE });
    expect(r).toMatchObject({ tipo: 'plataforma', estado: 'activa' });
    expect(plataforma.estado).toEqual({ estado: 'activa', pausaAcumuladaMs: DOS_DIAS });
  });

  it('dos pausas se acumulan', async () => {
    const { plataforma, deps } = armar();
    const fresco = (t: number) => ADMIN(t / 1000 - 10);
    await consultarAdministracion(deps(T0), fresco(T0), { tipo: 'plataforma-detener' });
    await consultarAdministracion(deps(T0 + 1000), fresco(T0 + 1000), { tipo: 'plataforma-reanudar', clave: CLAVE });
    await consultarAdministracion(deps(T0 + 5000), fresco(T0 + 5000), { tipo: 'plataforma-detener' });
    await consultarAdministracion(deps(T0 + 9000), fresco(T0 + 9000), { tipo: 'plataforma-reanudar', clave: CLAVE });
    expect(plataforma.estado.pausaAcumuladaMs).toBe(5000);
  });

  it('sin la clave correcta no se reanuda, aunque el ingreso sea reciente; y el intento fallido queda anotado', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    expect(await codigoDe(consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-reanudar', clave: 'otra' }))).toBe('no-permitido');
    expect(plataforma.estado.estado).toBe('detenida');
    expect(plataforma.fallidos).toEqual([T0]);
  });

  it('con la clave correcta pero un ingreso viejo (o sin dato de ingreso) tampoco', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    expect(await codigoDe(consultarAdministracion(deps(), ADMIN(T0 / 1000 - INGRESO_RECIENTE_SEG - 1), { tipo: 'plataforma-reanudar', clave: CLAVE }))).toBe('no-permitido');
    expect(await codigoDe(consultarAdministracion(deps(), { uid: 'admin-1', email: undefined }, { tipo: 'plataforma-reanudar', clave: CLAVE }))).toBe('no-permitido');
    expect(plataforma.estado.estado).toBe('detenida');
  });

  it('tres fallos en una hora bloquean hasta la clave correcta; pasada la hora se puede de nuevo', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    for (let i = 0; i < MAX_FALLIDOS_POR_HORA; i++) await codigoDe(consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-reanudar', clave: 'mal' }));
    const bloqueado = await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-reanudar', clave: CLAVE }).catch((e: Error) => e.message);
    expect(bloqueado).toContain('Demasiados intentos');
    expect(plataforma.estado.estado).toBe('detenida');
    const luego = T0 + 3_700_000;
    const r = await consultarAdministracion(deps(luego), ADMIN(luego / 1000 - 10), { tipo: 'plataforma-reanudar', clave: CLAVE });
    expect(r).toMatchObject({ estado: 'activa' });
  });

  it('si la clave de reanudación no está configurada no se puede reanudar desde el panel', async () => {
    const { plataforma, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    expect(await codigoDe(consultarAdministracion({ ...deps(), claveDeReanudacion: () => '' }, ADMIN(FRESCO), { tipo: 'plataforma-reanudar', clave: '' + 'x' }))).toBe('no-permitido');
    expect(plataforma.estado.estado).toBe('detenida');
  });

  it('la clave nunca queda en la auditoría', async () => {
    const { admin, deps } = armar();
    await consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-detener' });
    await codigoDe(consultarAdministracion(deps(), ADMIN(FRESCO), { tipo: 'plataforma-reanudar', clave: 'secreto-que-no-debe-quedar' }));
    expect(JSON.stringify(admin.registro)).not.toContain('secreto-que-no-debe-quedar');
    expect(admin.registro.some((r) => (r.consulta as { tipo?: string }).tipo === 'plataforma-reanudar')).toBe(true);
  });

  it('reanudar una plataforma que ya está activa no exige nada y no cambia nada', async () => {
    const { plataforma, deps } = armar();
    const r = await consultarAdministracion(deps(), ADMIN(0), { tipo: 'plataforma-reanudar', clave: 'cualquiera' });
    expect(r).toMatchObject({ estado: 'activa' });
    expect(plataforma.estado.pausaAcumuladaMs).toBe(0);
  });
});
