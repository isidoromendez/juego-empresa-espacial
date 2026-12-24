import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { NOMBRE_PENDIENTE, AvisoInvalido, CANDIDATOS_POR_AVISO, PersonalInvalido, avisosDe, candidatosDe, contratar, contratarDespierto, descartarCandidato, descartarDespierto, despedir, publicarAviso, publicarAvisoDespierto } from './contratacion.js';
import { gastoMensual } from './economia.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { proyectar } from './proyecciones.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;
const partida = () => crearPartida({ semilla: 7, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const candidatos = (n: ReturnType<typeof partida>) => Object.values(n.mundo.personas).filter((p) => p.candidatura);

describe('avisos y candidatos', () => {
  it('publicar agenda tres candidaturas y deja el aviso abierto', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    expect(avisosDe(nucleo.mundo)[avisoId]).toMatchObject({ estado: 'abierto', recibidos: 0, esperados: CANDIDATOS_POR_AVISO });
    expect(nucleo.agenda.filter((e) => e.tipo === 'candidatura')).toHaveLength(3);
  });

  it('con el tiempo aparecen los tres candidatos y el aviso se cierra', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    const poco = avanzarMundo(nucleo, T0 + 20 * 60_000).nucleo;
    expect(candidatos(poco)).toHaveLength(0); // el primero tarda al menos 30 minutos
    const final = avanzarMundo(nucleo, T0 + 40 * HORA);
    const cs = candidatos(final.nucleo);
    expect(cs).toHaveLength(3);
    expect(cs.every((c) => c.empresaId === null && c.puesto === 'Piloto' && c.candidatura!.avisoId === avisoId)).toBe(true);
    expect(new Set(cs.map((c) => c.id)).size).toBe(3);
    expect(avisosDe(final.nucleo.mundo)[avisoId]!.estado).toBe('cerrado');
    expect(final.salidas.filter((s) => s.tipo === 'candidato-nuevo')).toHaveLength(3);
  });

  it('es determinístico: la misma semilla da los mismos candidatos', () => {
    const a = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Mecánico', T0).nucleo, T0 + 40 * HORA).nucleo;
    const b = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Mecánico', T0).nucleo, T0 + 40 * HORA).nucleo;
    expect(a).toEqual(b);
  });

  it('rechaza puestos que no existen, empresas sin dueño y avisos repetidos', () => {
    expect(() => publicarAviso(partida(), EMPRESA_DEL_JUGADOR, '<b>', T0)).toThrow(AvisoInvalido);
    expect(() => publicarAviso(partida(), EMPRESA_DEL_JUGADOR, ' ', T0)).toThrow(AvisoInvalido);
    expect(() => publicarAviso(partida(), 'e-orbital', 'Piloto', T0)).toThrow(AvisoInvalido);
    const { nucleo } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    expect(() => publicarAviso(nucleo, EMPRESA_DEL_JUGADOR, 'Piloto', T0)).toThrow(AvisoInvalido);
    expect(() => publicarAviso(nucleo, EMPRESA_DEL_JUGADOR, 'Mecánico', T0)).not.toThrow();
  });

  it('los candidatos no suman sueldos ni canales, y las proyecciones no muestran rasgos ni defectos', () => {
    const final = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    const antes = partida().mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.sueldos.length;
    expect(final.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.sueldos).toHaveLength(antes);
    const p = proyectar(final);
    expect(p.filter((x) => x.ruta.includes('/candidaturas/'))).toHaveLength(3);
    expect(p.filter((x) => x.ruta.includes('/avisos/'))).toHaveLength(1);
    expect(p.some((x) => x.ruta.includes('/canales/c-p-c-'))).toBe(false);
    const texto = JSON.stringify(p);
    expect(texto).not.toMatch(/rasgos|defectos|cautela|temerario/);
  });
});

describe('contratar y despedir', () => {
  const lista = () => {
    const n = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    return { n, ids: candidatos(n).map((c) => c.id) };
  };
  const fin = (n: ReturnType<typeof partida>) => n.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas;

  it('contratar suma el sueldo al gasto mensual, cierra el aviso y descarta a los otros candidatos', () => {
    const { n, ids } = lista();
    const antes = gastoMensual(fin(n));
    const r = contratar(n, EMPRESA_DEL_JUGADOR, ids[0]!);
    const p = r.nucleo.mundo.personas[ids[0]!]!;
    expect(p.empresaId).toBe(EMPRESA_DEL_JUGADOR);
    expect(p.candidatura).toBeUndefined();
    expect(gastoMensual(fin(r.nucleo))).toBe(antes + r.sueldo);
    expect(candidatos(r.nucleo)).toHaveLength(0);
    expect(r.nucleo.mundo.personas[ids[1]!]).toBeUndefined();
    expect(Object.values(avisosDe(r.nucleo.mundo))[0]!.estado).toBe('cerrado');
    // El contratado ya tiene legajo y canal; los descartados ya no tienen candidatura.
    const rutas = proyectar(r.nucleo).map((x) => x.ruta);
    expect(rutas).toContain(`empresas/${EMPRESA_DEL_JUGADOR}/legajos/${ids[0]}`);
    expect(rutas).toContain(`empresas/${EMPRESA_DEL_JUGADOR}/canales/c-${ids[0]}`);
    expect(rutas.some((x) => x.includes('/candidaturas/'))).toBe(false);
  });

  it('al contratar, el alta lleva lo que le importa por su puesto', () => {
    const { n, ids } = lista();
    const r = contratar(n, EMPRESA_DEL_JUGADOR, ids[0]!);
    const alta = r.nucleo.mundo.altasPendientes!.filter((a) => a.personaId === ids[0]).at(-1)!;
    expect(alta.area).toContain('Piloto');
  });

  it('no se puede contratar a alguien que no es candidato', () => {
    const { n } = lista();
    expect(() => contratar(n, EMPRESA_DEL_JUGADOR, 'p-piloto')).toThrow(PersonalInvalido);
    expect(() => contratar(n, 'e-orbital', 'p-c-av-1-1')).toThrow(PersonalInvalido);
  });

  it('despedir paga un mes de indemnización, saca el sueldo y deja a la persona sin empresa', () => {
    const n = partida();
    const cajaAntes = fin(n).caja;
    const r = despedir(n, EMPRESA_DEL_JUGADOR, 'p-piloto');
    expect(r.indemnizacion).toBe(6_000);
    expect(fin(r.nucleo).caja).toBe(cajaAntes - 6_000);
    expect(fin(r.nucleo).sueldos.some((s) => s.id === 'p-piloto')).toBe(false);
    const p = r.nucleo.mundo.personas['p-piloto']!;
    expect(p.empresaId).toBeNull();
    expect(r.movimientos).toEqual([{ concepto: 'indemnizacion', monto: -6_000 }]);
    const rutas = proyectar(r.nucleo).map((x) => x.ruta);
    expect(rutas).not.toContain(`empresas/${EMPRESA_DEL_JUGADOR}/legajos/p-piloto`);
    expect(rutas).not.toContain(`empresas/${EMPRESA_DEL_JUGADOR}/canales/c-p-piloto`);
  });

  it('no se puede despedir a quien no trabaja en la empresa', () => {
    expect(() => despedir(partida(), EMPRESA_DEL_JUGADOR, 'p-selene')).toThrow(PersonalInvalido);
    expect(() => despedir(partida(), EMPRESA_DEL_JUGADOR, 'nadie')).toThrow(PersonalInvalido);
  });
});

describe('descartar candidatos', () => {
  const conTres = () => avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;

  it('saca al candidato de la lista, sin costo, y deja a los demás', () => {
    const n = conTres();
    const [a, ...otros] = candidatos(n);
    const antes = n.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas;
    const r = descartarCandidato(n, EMPRESA_DEL_JUGADOR, a!.id);
    expect(r.mundo.personas[a!.id]).toBeUndefined();
    expect(candidatos(r).map((c) => c.id).sort()).toEqual(otros.map((c) => c.id).sort());
    expect(r.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas).toEqual(antes);
    expect(proyectar(r).filter((x) => x.ruta.includes('/candidaturas/'))).toHaveLength(2);
  });

  it('con el aviso todavía abierto, sigue abierto; y se puede descartar a todos', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    const uno = avanzarMundo(nucleo, T0 + 5 * HORA).nucleo; // llegó alguno, no todos
    const [c] = candidatos(uno);
    if (c) expect(avisosDe(descartarCandidato(uno, EMPRESA_DEL_JUGADOR, c.id).mundo)[avisoId]!.estado).toBe('abierto');
    let n = conTres();
    for (const x of candidatos(n)) n = descartarCandidato(n, EMPRESA_DEL_JUGADOR, x.id);
    expect(candidatos(n)).toHaveLength(0);
    expect(() => publicarAviso(n, EMPRESA_DEL_JUGADOR, 'Piloto', T0 + 41 * HORA)).not.toThrow(); // se puede publicar otro
  });

  it('rechaza lo que no es un candidato de la empresa', () => {
    const n = conTres();
    expect(() => descartarCandidato(n, EMPRESA_DEL_JUGADOR, 'nadie')).toThrow(PersonalInvalido);
    expect(() => descartarCandidato(n, EMPRESA_DEL_JUGADOR, 'p-orbital')).toThrow(PersonalInvalido);
    expect(() => descartarCandidato(n, 'e-orbital', candidatos(n)[0]!.id)).toThrow(PersonalInvalido);
  });
});

describe('contratar y publicar como miembro despertado, con topes duros', () => {
  const conCandidatos = () => avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;

  it('acepta cualquier puesto razonable: los puestos los define el rubro, no el motor', () => {
    expect(() => publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Ingeniera de cultivos', T0)).not.toThrow();
  });

  it('un miembro de la empresa contrata, y el motor deja el sueldo y el registro; uno de otra empresa no', () => {
    const n = conCandidatos();
    const c = candidatosDe(n.mundo, EMPRESA_DEL_JUGADOR)[0]!;
    const ajeno = contratarDespierto(n, EMPRESA_DEL_JUGADOR, 'p-selene', c.id, T0 + 41 * HORA);
    expect(ajeno.aplicada).toBe(false);
    const r = contratarDespierto(n, EMPRESA_DEL_JUGADOR, 'p-orbital', c.id, T0 + 41 * HORA);
    expect(r.aplicada).toBe(true);
    expect(r.nucleo.mundo.personas[c.id]!.empresaId).toBe(EMPRESA_DEL_JUGADOR);
    expect(r.nucleo.mundo.contrataciones).toEqual([T0 + 41 * HORA]);
    expect(r.salidas[0]).toMatchObject({ tipo: 'contratacion' });
  });

  it('descarta un candidato, y si ya no está no cambia nada', () => {
    const n = conCandidatos();
    const c = candidatosDe(n.mundo, EMPRESA_DEL_JUGADOR)[0]!;
    const r = descartarDespierto(n, EMPRESA_DEL_JUGADOR, 'p-orbital', c.id);
    expect(r.aplicada).toBe(true);
    expect(r.nucleo.mundo.personas[c.id]).toBeUndefined();
    expect(descartarDespierto(r.nucleo, EMPRESA_DEL_JUGADOR, 'p-orbital', c.id).aplicada).toBe(false);
  });

  it('tope de contrataciones por semana: la sexta se rechaza, y pasada la semana vuelve a andar', () => {
    const n = conCandidatos();
    const c = candidatosDe(n.mundo, EMPRESA_DEL_JUGADOR)[0]!;
    const lleno = { ...n, mundo: { ...n.mundo, contrataciones: [T0 + 41 * HORA - 1, T0 + 41 * HORA - 2, T0 + 41 * HORA - 3, T0 + 41 * HORA - 4, T0 + 41 * HORA - 5] } };
    expect(() => contratar(lleno, EMPRESA_DEL_JUGADOR, c.id, T0 + 41 * HORA)).toThrow(PersonalInvalido);
    expect(contratarDespierto(lleno, EMPRESA_DEL_JUGADOR, 'p-orbital', c.id, T0 + 41 * HORA).aplicada).toBe(false);
    expect(contratarDespierto(lleno, EMPRESA_DEL_JUGADOR, 'p-orbital', c.id, T0 + 41 * HORA + 8 * 24 * HORA).aplicada).toBe(true);
  });

  it('publicar como miembro: hay tope de avisos abiertos por empresa', () => {
    let n = partida();
    for (const puesto of ['Piloto', 'Mecánico', 'Contador']) {
      const r = publicarAvisoDespierto(n, EMPRESA_DEL_JUGADOR, 'p-orbital', puesto, T0);
      expect(r.aplicada).toBe(true);
      n = r.nucleo;
    }
    expect(publicarAvisoDespierto(n, EMPRESA_DEL_JUGADOR, 'p-orbital', 'Jardinero', T0)).toMatchObject({ aplicada: false });
  });
});

describe('el candidato nace sin nombre (N1)', () => {
  it('el mundo no sortea nombres: deja un nombre pendiente y pide el alta con el puesto, la empresa y el lugar', () => {
    const final = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    const cs = candidatos(final);
    expect(cs.every((c) => c.nombre === NOMBRE_PENDIENTE)).toBe(true);
    const altas = (final.mundo.altasPendientes ?? []).filter((a) => cs.some((c) => c.id === a.personaId));
    expect(altas).toHaveLength(3);
    expect(altas.every((a) => a.nombre === undefined && a.perfil?.puesto === 'Piloto' && a.perfil.empresa === 'X' && /latitud/.test(a.perfil.lugar ?? ''))).toBe(true);
  });
});
