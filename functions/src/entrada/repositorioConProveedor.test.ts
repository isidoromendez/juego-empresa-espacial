import { describe, expect, it } from 'vitest';
import { crearNucleoVacio, guardable, type Persona } from '@light-delay/motor';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const persona: Persona = {
  id: 'p-1',
  nombre: 'Marina',
  puesto: 'rrhh',
  empresaId: null,
  ubicacion: { tipo: 'lugar', lugarId: 'tierra' } as never,
  rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5 },
  defectos: [],
  relaciones: {},
};

function armar() {
  const base = new RepositorioEnMemoria();
  const n = crearNucleoVacio(1, 0);
  base.crearMundo('m1', guardable({ ...n, mundo: { ...n.mundo, personas: { 'p-1': persona } } }));
  const prov = new RepositorioDePersonasEnMemoria();
  return { base, prov, repo: new RepositorioConProveedor(base, prov, () => 5) };
}

const cambios = (nucleo: ReturnType<typeof guardable>) => ({ nucleo, huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: 'c1', respuesta: null, procesadoEn: 0 } });

describe('repositorio con proveedor de personas', () => {
  it('al guardar copia las personas al proveedor, y al leer el proveedor manda sobre el núcleo', async () => {
    const { repo, prov } = armar();
    await repo.transaccion('m1', async (tx) => {
      const l = (await tx.leerNucleo())!;
      const g = l.guardado as ReturnType<typeof guardable>;
      const p = g.nucleo.mundo.personas['p-1']!;
      await tx.guardar(cambios({ ...g, nucleo: { ...g.nucleo, mundo: { ...g.nucleo.mundo, personas: { 'p-1': { ...p, relaciones: { e1: { confianza: 0.3, lealtad: 0.3, roces: 0 } } } } } } }));
    });
    const f = (await prov.leer('m1', 'p-1'))!;
    expect(f.nombre).toBe('Marina');
    expect(f.relaciones['e1']?.confianza).toBe(0.3);
    // El proveedor cambia por su lado; el juego lo ve en la próxima lectura.
    await prov.guardar('m1', { ...f, relaciones: { e1: { confianza: 0.9, lealtad: 0.3, roces: 0 } } });
    const visto = await repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo.mundo.personas['p-1']!.relaciones['e1']?.confianza);
    expect(visto).toBe(0.9);
  });

  it('si la transacción falla, no se copia nada al proveedor', async () => {
    const { repo, prov } = armar();
    await expect(
      repo.transaccion('m1', async (tx) => {
        const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
        await tx.guardar(cambios(g));
        throw new Error('falló');
      }),
    ).rejects.toThrow('falló');
    expect(await prov.listar('m1')).toHaveLength(0);
  });
});
