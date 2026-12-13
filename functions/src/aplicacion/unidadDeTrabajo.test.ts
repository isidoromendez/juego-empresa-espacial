import { createHash } from 'node:crypto';
import { type Nucleo, crearNucleoVacio, guardable, nuevaEmpresa, proyectar } from '@light-delay/motor';
import { validarProyeccion } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { ejecutarEnUnidad, MundoInexistente } from './unidadDeTrabajo.js';

const huella = (t: string): string => createHash('sha256').update(t).digest('hex');
const T0 = Date.parse('2026-12-12T00:00:00Z');

function conEmpresa(n: Nucleo, caja: number): Nucleo {
  const e = nuevaEmpresa('e1', 'Transportes Lunares', 'logística', 'u1');
  return { ...n, mundo: { ...n.mundo, empresas: { e1: { ...e, finanzas: { ...e.finanzas, caja } } } } };
}

function repoConMundo(): RepositorioEnMemoria {
  const repo = new RepositorioEnMemoria();
  repo.crearMundo('m1', guardable(conEmpresa(crearNucleoVacio(1, T0), 150000)));
  return repo;
}

const sumarCaja =
  (monto: number) =>
  (n: Nucleo) => {
    const e = n.mundo.empresas['e1']!;
    const nuevo = conEmpresa(n, e.finanzas.caja + monto);
    return { nucleo: nuevo, respuesta: { caja: e.finanzas.caja + monto } };
  };

const pedido = (idempotencia: string, monto: number) => ({
  mundoId: 'm1',
  idempotencia,
  ahoraMs: T0,
  operacion: sumarCaja(monto),
});

const caja = (repo: RepositorioEnMemoria): number =>
  (repo.mundos.get('m1')!.guardado as ReturnType<typeof guardable>).nucleo.mundo.empresas['e1']!.finanzas.caja;

describe('unidad de trabajo', () => {
  it('repetir el mismo comando no lo duplica y devuelve la misma respuesta', async () => {
    const repo = repoConMundo();
    const a = await ejecutarEnUnidad(repo, huella, pedido('c1', 1000));
    const b = await ejecutarEnUnidad(repo, huella, pedido('c1', 1000));
    expect(caja(repo)).toBe(151000);
    expect(a).toEqual({ respuesta: { caja: 151000 }, repetido: false });
    expect(b).toEqual({ respuesta: { caja: 151000 }, repetido: true });
  });

  it('un comando distinto sí se aplica', async () => {
    const repo = repoConMundo();
    await ejecutarEnUnidad(repo, huella, pedido('c1', 1000));
    await ejecutarEnUnidad(repo, huella, pedido('c2', 1000));
    expect(caja(repo)).toBe(152000);
  });

  it('escribe solo las proyecciones que cambiaron', async () => {
    const repo = repoConMundo();
    await ejecutarEnUnidad(repo, huella, pedido('c1', 1000));
    const m = repo.mundos.get('m1')!;
    expect([...m.proyecciones.keys()].sort()).toEqual(['empresas/e1', 'empresas/e1/privado/finanzas']);
    const antes = repo.escrituras;
    await ejecutarEnUnidad(repo, huella, pedido('c2', 1000));
    // núcleo + comando + solo finanzas (la empresa no cambió)
    expect(repo.escrituras - antes).toBe(3);
  });

  it('las proyecciones escritas cumplen el contrato del modelo', async () => {
    const repo = repoConMundo();
    await ejecutarEnUnidad(repo, huella, pedido('c1', 1));
    for (const [ruta, datos] of repo.mundos.get('m1')!.proyecciones) {
      expect(validarProyeccion(ruta, datos), ruta).toEqual({ ok: true });
    }
    for (const p of proyectar(conEmpresa(crearNucleoVacio(1, T0), 5))) {
      expect(validarProyeccion(p.ruta, p.datos), p.ruta).toEqual({ ok: true });
    }
  });

  it('un conflicto de escritura se reintenta y confirma una sola vez', async () => {
    const repo = repoConMundo();
    let molestar = true;
    repo.antesDeConfirmar = (id) => {
      if (molestar) {
        molestar = false;
        repo.tocar(id);
      }
    };
    await ejecutarEnUnidad(repo, huella, pedido('c1', 1000));
    expect(repo.intentos).toBe(2);
    expect(caja(repo)).toBe(151000);
  });

  it('si la operación falla no se escribe nada', async () => {
    const repo = repoConMundo();
    await expect(
      ejecutarEnUnidad(repo, huella, {
        ...pedido('c1', 1),
        operacion: () => {
          throw new Error('no se puede');
        },
      }),
    ).rejects.toThrow('no se puede');
    expect(repo.escrituras).toBe(0);
    expect(caja(repo)).toBe(150000);
  });

  it('un mundo que no existe da error claro', async () => {
    const repo = new RepositorioEnMemoria();
    await expect(ejecutarEnUnidad(repo, huella, pedido('c1', 1))).rejects.toBeInstanceOf(MundoInexistente);
  });
});
