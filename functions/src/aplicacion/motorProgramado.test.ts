import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { NucleoGuardado } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from './configuracion.js';
import { ejecutarComando } from './ejecutarComando.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const crear = async (repo: RepositorioEnMemoria, uid: string) =>
  ejecutarComando(
    uid,
    { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(uid.length * 7)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } },
    { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 },
  );
const LARGA = { diasHibernacion: 100 };
const proximoSueldo = (repo: RepositorioEnMemoria, uid: string) =>
  (repo.mundos.get(mundoDe(uid))!.guardado as NucleoGuardado).nucleo.agenda.filter((e) => e.tipo === 'pago-sueldos').reduce((m, e) => Math.min(m, e.en), Infinity);

describe('pasadaDelMotor', () => {
  it('avanza los mundos con eventos vencidos y no toca los que no', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    expect((await pasadaDelMotor(repo, huellaSha256, T0 + 1000, LARGA)).avanzados).toBe(0);
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA, LARGA);
    expect(r.candidatos).toBe(1);
    expect(r.avanzados).toBe(1);
    expect(r.fallidos).toEqual([]);
    expect(proximoSueldo(repo, 'u1')).toBeGreaterThan(T0 + 35 * MS_POR_DIA); // se pagaron los sueldos del mes
  });

  it('no avanza mundos hibernados (más de 3 días sin abrir)', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA);
    expect(r.candidatos).toBe(0);
  });

  it('respeta el tope por pasada', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    await crear(repo, 'u22');
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA, LARGA, 1);
    expect(r.candidatos).toBe(2);
    expect(r.avanzados).toBe(1);
  });
});
