import { describe, expect, it } from 'vitest';
import { crearNucleoVacio, guardable, type Persona } from '@light-delay/motor';
import { altaDeInteres, bajaDeInteres } from '@light-delay/personas';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const persona: Persona = {
  id: 'p-1',
  nombre: 'Marina',
  puesto: 'rrhh',
  empresaId: 'e1',
  ubicacion: { tipo: 'lugar', lugarId: 'tierra' } as never,
};

function armar() {
  const base = new RepositorioEnMemoria();
  const n = crearNucleoVacio(1, 0);
  base.crearMundo('m1', guardable({ ...n, mundo: { ...n.mundo, personas: { 'p-1': persona } } }));
  const prov = new RepositorioDePersonasEnMemoria();
  const proveedor = new ProveedorDePersonas({ repo: prov, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => 5 });
  return { base, prov, repo: new RepositorioConProveedor(base, prov, () => 5, proveedor) };
}

const cambios = (nucleo: ReturnType<typeof guardable>) => ({ nucleo, huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: 'c1', respuesta: null, procesadoEn: 0 } });

const guardarConMundo = (repo: RepositorioConProveedor, cambio: Record<string, unknown>) =>
  repo.transaccion('m1', async (tx) => {
    const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
    await tx.guardar(cambios({ ...g, nucleo: { ...g.nucleo, mundo: { ...g.nucleo.mundo, ...cambio } as never } }));
  });
const mundoVisto = (repo: RepositorioConProveedor) => repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo.mundo as unknown as Record<string, unknown> & { personas: Record<string, Persona & { trato?: string[] }> });

describe('repositorio con proveedor de personas', () => {
  it('un alta pendiente crea a la persona en el proveedor (con rasgos propios) y se saca del mundo', async () => {
    const { repo, prov } = armar();
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Marina', trataCon: 'e1' }] });
    const f = (await prov.leer('m1', 'p-1'))!;
    expect(f.nombre).toBe('Marina');
    expect(f.rasgos.cautela).toBeGreaterThanOrEqual(0);
    expect(f.relaciones['e1']).toBeDefined();
    expect((await mundoVisto(repo))['altasPendientes']).toBeUndefined();
  });

  it('un personaje con rasgos fijos conserva esos rasgos; repetir el alta no cambia nada, y un trato nuevo suma la relación', async () => {
    const { repo, prov } = armar();
    const rasgos = { cautela: 0.6, ambicion: 0.4, empatia: 0.7, disciplina: 0.7 };
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Marina', rasgos, defectos: [], trataCon: 'e1' }] });
    const f = (await prov.leer('m1', 'p-1'))!;
    expect(f.rasgos).toEqual(rasgos);
    await prov.guardar('m1', { ...f, relaciones: { e1: { confianza: 0.9, lealtad: 0.3, roces: 0 } } });
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Otro', trataCon: 'e1' }, { personaId: 'p-1', nombre: 'Otro', trataCon: 'e2' }] });
    const despues = (await prov.leer('m1', 'p-1'))!;
    expect(despues.nombre).toBe('Marina');
    expect(despues.relaciones['e1']?.confianza).toBe(0.9);
    expect(despues.relaciones['e2']).toBeDefined();
  });

  it('al leer, el juego ve el nombre y el trato en palabras, nunca rasgos ni números', async () => {
    const { repo } = armar();
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Marina', trataCon: 'e1' }] });
    const p = (await mundoVisto(repo)).personas['p-1']!;
    expect(p.trato?.length).toBeGreaterThan(0);
    expect(JSON.stringify(p)).not.toMatch(/rasgos|defectos|confianza|lealtad|roces/);
  });

  it('al leer, un candidato muestra el sueldo que pidió al presentarse; hasta entonces no lo tiene', async () => {
    const { repo, prov } = armar();
    const cand = { id: 'p-c', nombre: 'Candidato nuevo', puesto: 'Piloto', empresaId: null, ubicacion: persona.ubicacion, candidatura: { avisoId: 'av-1', empresaId: 'e1' } } as unknown as Persona;
    await guardarConMundo(repo, { personas: { 'p-1': persona, 'p-c': cand } });
    expect((await mundoVisto(repo)).personas['p-c']!.candidatura!.sueldoPedido).toBeUndefined();
    await prov.guardar('m1', { personaId: 'p-c', nombre: 'Ximena Acosta', estado: 'activa', creadaEnMs: 1, pretension: 8_000, rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5 }, defectos: [], relaciones: {}, memoria: { personaId: 'p-c', datos: [] }, historial: { personaId: 'p-c', totales: {}, porSujeto: {}, recientes: [] } });
    const visto = (await mundoVisto(repo)).personas['p-c']!;
    expect(visto.nombre).toBe('Ximena Acosta');
    expect(visto.candidatura!.sueldoPedido).toBe(8_000);
  });

  it('al leer, el juego ve los intereses vigentes de la persona con la versión del conjunto, y los vencidos o dados de baja desaparecen', async () => {
    const { repo, prov } = armar();
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Marina', trataCon: 'e1' }] });
    const sin = (await mundoVisto(repo)).personas['p-1']!;
    expect(sin).not.toHaveProperty('intereses');
    expect(sin).not.toHaveProperty('versionDeIntereses');
    const f = (await prov.leer('m1', 'p-1'))!; // el reloj del test está en 5 ms
    const conUno = altaDeInteres(f.memoria, { id: 'i-1', clase: 'propio', texto: 'Avisame cuando la nave quede libre.', venceMs: 86_400_000 }, 2);
    await prov.guardar('m1', { ...f, memoria: conUno });
    const p1 = (await mundoVisto(repo)).personas['p-1']!;
    expect(p1.intereses?.map((i) => i.id)).toEqual(['i-1']);
    const v1 = p1.versionDeIntereses!;
    const conDos = altaDeInteres(conUno, { id: 'i-2', clase: 'area', texto: 'Lo de mi área.' }, 3);
    await prov.guardar('m1', { ...f, memoria: conDos });
    const p2 = (await mundoVisto(repo)).personas['p-1']!;
    expect(p2.intereses).toHaveLength(2);
    expect(p2.versionDeIntereses).not.toBe(v1); // un alta cambia la versión
    await prov.guardar('m1', { ...f, memoria: bajaDeInteres(conDos, 'i-1') });
    expect((await mundoVisto(repo)).personas['p-1']!.intereses?.map((i) => i.id)).toEqual(['i-2']);
  });

  it('los hechos que deja el motor pasan al historial del proveedor y se sacan del mundo; si la persona no existe todavía, esperan', async () => {
    const { repo, prov } = armar();
    await guardarConMundo(repo, { hechosPendientes: [{ personaId: 'p-1', enMs: 1000, clase: 'acierto', area: 'pedidos' }] });
    expect(await prov.leer('m1', 'p-1')).toBeUndefined(); // sin alta, no hay a quién anotarle el hecho
    expect((await mundoVisto(repo))['hechosPendientes']).toHaveLength(1);
    await guardarConMundo(repo, { altasPendientes: [{ personaId: 'p-1', nombre: 'Marina' }] });
    expect((await prov.leer('m1', 'p-1'))!.historial.totales['acierto|pedidos']).toBe(1);
    expect((await mundoVisto(repo))['hechosPendientes']).toBeUndefined();
  });

  it('si la transacción falla, no se copia nada al proveedor', async () => {
    const { repo, prov } = armar();
    await expect(
      repo.transaccion('m1', async (tx) => {
        const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
        await tx.guardar(cambios({ ...g, nucleo: { ...g.nucleo, mundo: { ...g.nucleo.mundo, altasPendientes: [{ personaId: 'p-1', nombre: 'Marina' }] } as never } }));
        throw new Error('falló');
      }),
    ).rejects.toThrow('falló');
    expect(await prov.listar('m1')).toHaveLength(0);
  });
});
