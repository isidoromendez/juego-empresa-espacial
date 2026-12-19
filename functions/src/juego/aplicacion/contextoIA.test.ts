import { EsquemaLectura, aplanarEstructura, ejemploDeEstructura, sistemaDeLectura } from './contextoIA.js';
import { avanzarMundo, crearPartida, guardarInforme, publicarAviso } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { EsquemaRespuesta, SISTEMA_RESPONDER, usuarioParaResponder } from './contextoIA.js';

const n = () => crearPartida({ semilla: 5, ahoraMs: 0, duenoUid: 'u1', nombreEmpresa: 'Astilleros', rubro: 'turismo' });

describe('contexto para la IA', () => {
  it('describe a la persona y el trato en palabras, nunca con números', () => {
    const u = usuarioParaResponder(n(), 'p-piloto', 'Hola, ¿cómo va todo?');
    expect(u).toContain('Nombre: Lucía Pereyra. Puesto: Piloto.');
    expect(u).toMatch(/cautela (alta|media|baja)/);
    expect(u).toContain('EMPRESA: Astilleros (turismo).');
    expect(u).toContain('TRATO CON EL JEFE:');
    expect(u).not.toMatch(/\d\.\d/); // ningún decimal de los rasgos ni de la relación
    expect(u.endsWith('Lucía Pereyra:')).toBe(true);
  });

  it('incluye los hechos del mundo: la flota real y que no hay otros lanzamientos', () => {
    const u = usuarioParaResponder(n(), 'p-piloto', 'hola');
    expect(u).toContain('HECHOS DEL MUNDO: la flota del jefe es');
    expect(u).toContain('LN-CG-0001');
    expect(u).toContain('No hay otros cargueros, lanzamientos ni cargas programados');
    expect(SISTEMA_RESPONDER).toContain('HECHOS DEL MUNDO');
  });

  it('los hechos incluyen los avisos publicados y cuántos candidatos llegaron', () => {
    expect(usuarioParaResponder(n(), 'p-rrhh', 'hola')).toContain('Contratación: no hay avisos publicados.');
    const conAviso = publicarAviso(n(), 'e-jugador', 'Piloto', 0).nucleo;
    expect(usuarioParaResponder(conAviso, 'p-rrhh', 'hola')).toContain('aviso de piloto abierto (0 de 3 candidatos recibidos)');
  });

  it('la jefa de RRHH conoce a los candidatos, lo que piden y su propio informe; los demás no', () => {
    const base = avanzarMundo(publicarAviso(n(), 'e-jugador', 'Piloto', 0).nucleo, 40 * 3_600_000).nucleo;
    const [a, b] = Object.values(base.mundo.personas).filter((p) => p.candidatura).sort((x, y) => x.id.localeCompare(y.id));
    const conInforme = guardarInforme(base, a!.id, 'Me pareció prolija, sin nada preocupante.');
    const u = usuarioParaResponder(conInforme, 'p-rrhh', 'contame de los candidatos');
    expect(u).toContain(`${a!.nombre} (piloto, pide ${a!.candidatura!.sueldoPedido} por mes; tu informe al jefe: "Me pareció prolija`);
    expect(u).toContain(`${b!.nombre} (piloto, pide ${b!.candidatura!.sueldoPedido} por mes; todavía no te pidió el informe`);
    const lista = u.slice(u.indexOf('Candidatos en la lista'), u.indexOf('No hay otros cargueros'));
    expect(lista).not.toMatch(/rasgos|defectos|cautela|temerario|ambicion|empatia/i); // lo oculto del candidato no sale
    expect(usuarioParaResponder(conInforme, 'p-orbital', 'hola')).not.toContain('Candidatos en la lista');
  });

  it('lo variable va al final y la conversación reciente se limita', () => {
    const recientes = Array.from({ length: 12 }, (_, i) => ({ de: (i % 2 ? 'persona' : 'jugador') as 'jugador' | 'persona', texto: `m${i}` }));
    const u = usuarioParaResponder(n(), 'p-selene', 'último', recientes);
    expect(u).not.toContain('m3');
    expect(u).toContain('m11');
    expect(u.indexOf('PERSONA:')).toBeLessThan(u.indexOf('CONVERSACIÓN:'));
  });

  it('es determinístico (sirve de snapshot) y las instrucciones son estables', () => {
    expect(usuarioParaResponder(n(), 'p-piloto', 'hola')).toBe(usuarioParaResponder(n(), 'p-piloto', 'hola'));
    expect(SISTEMA_RESPONDER).toContain('castellano rioplatense');
  });

  it('el esquema rechaza lo que no sirve y completa propuestas', () => {
    expect(EsquemaRespuesta.parse({ texto: 'Ok' }).propuestas).toEqual([]);
    expect(() => EsquemaRespuesta.parse({ texto: '' })).toThrow();
    expect(() => EsquemaRespuesta.parse({ texto: 'a'.repeat(601) })).toThrow();
    expect(() => EsquemaRespuesta.parse({ texto: 'x', propuestas: [{ tipo: 'hackear' }] })).toThrow();
  });

  it('personas distintas dan contextos distintos', () => {
    expect(usuarioParaResponder(n(), 'p-piloto', 'hola')).not.toBe(usuarioParaResponder(n(), 'p-selene', 'hola'));
  });
});

describe('estructura de una postura en la lectura', () => {
  it('si el modelo anida las condiciones y acciones, se aplanan con punto', () => {
    expect(aplanarEstructura({ familia: 'pedidos', cuando: { cliente: 'e-selene' }, hace: { nivel: 'consultar' } })).toEqual({ familia: 'pedidos', 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' });
    const r = EsquemaLectura.parse({ propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', cuando: { cliente: 'e-selene' }, hace: { nivel: 'consultar' } }, texto: 'Con Selene, consultar.' }] });
    expect(r.propuestas[0]).toMatchObject({ estructura: { 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' } });
  });

  it('las claves planas pasan tal cual', () => {
    expect(aplanarEstructura({ familia: 'pedidos', 'cuando.cliente': 'x' })).toEqual({ familia: 'pedidos', 'cuando.cliente': 'x' });
  });

  it('el prompt incluye un ejemplo plano armado con el catálogo', () => {
    const ejemplo = JSON.parse(ejemploDeEstructura()) as Record<string, unknown>;
    expect(ejemplo['familia']).toBe('pedidos');
    expect(Object.keys(ejemplo).every((k) => k === 'familia' || k.includes('.'))).toBe(true);
    expect(sistemaDeLectura()).toContain(ejemploDeEstructura());
  });
});
