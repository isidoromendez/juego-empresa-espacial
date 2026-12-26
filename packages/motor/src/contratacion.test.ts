import { describe, expect, it } from 'vitest';
import { avanzarMundo } from './mundo.js';
import { mercadoLaboral, NOMBRE_PENDIENTE, AvisoInvalido, CANDIDATOS_POR_AVISO, PersonalInvalido, avisosDe, candidatosDe, contratar, contratarDespierto, despedirDespierto, descartarCandidato, descartarDespierto, despedir, publicarAviso, publicarAvisoDespierto } from './contratacion.js';
import { gastoMensual } from './economia.js';
import type { Persona } from './nucleo.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { proyectar } from './proyecciones.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;
const partida = () => crearPartida({ semilla: 7, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const candidatos = (n: ReturnType<typeof partida>) => Object.values(n.mundo.personas).filter((p) => p.candidatura);


/** Lo que hace el proveedor de personas al darlos de alta: cada candidato decide cuánto pide. */
const presentar = <T extends { mundo: { personas: Record<string, Persona> } }>(n: T, sueldo = 6_000): T => ({
  ...n,
  mundo: { ...n.mundo, personas: Object.fromEntries(Object.entries(n.mundo.personas).map(([id, p]) => [id, p.candidatura ? { ...p, candidatura: { ...p.candidatura, sueldoPedido: sueldo } } : p])) },
});

describe('avisos y candidatos', () => {
  it('publicar agenda solo la llegada del primero y el vencimiento del aviso, y lo deja abierto', () => {
    const { nucleo, avisoId } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    expect(avisosDe(nucleo.mundo)[avisoId]).toMatchObject({ estado: 'abierto', recibidos: 0, esperados: CANDIDATOS_POR_AVISO });
    expect(nucleo.agenda.filter((e) => e.tipo === 'candidatura')).toHaveLength(1);
    expect(nucleo.agenda.filter((e) => e.tipo === 'aviso-vence')).toHaveLength(1);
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
    const final = presentar(avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo);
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
    const n = presentar(avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo);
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

  it('no se contrata si la caja no cubre un mes de gastos con el nuevo sueldo; con justo lo necesario sí', () => {
    const { n, ids } = lista();
    const sueldo = n.mundo.personas[ids[0]!]!.candidatura!.sueldoPedido!;
    const conCaja = (caja: number) => ({ ...n, mundo: { ...n.mundo, empresas: { ...n.mundo.empresas, [EMPRESA_DEL_JUGADOR]: { ...n.mundo.empresas[EMPRESA_DEL_JUGADOR]!, finanzas: { ...fin(n), caja } } } } });
    const gasto = gastoMensual(fin(n)) + sueldo;
    expect(() => contratar(conCaja(gasto - 1), EMPRESA_DEL_JUGADOR, ids[0]!)).toThrow(/caja no alcanza/);
    expect(contratar(conCaja(gasto), EMPRESA_DEL_JUGADOR, ids[0]!).sueldo).toBe(sueldo);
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
    expect(r.movimientos).toEqual([{ concepto: 'indemnizacion', monto: -6_000, persona: 'p-piloto' }]);
    const rutas = proyectar(r.nucleo).map((x) => x.ruta);
    expect(rutas).not.toContain(`empresas/${EMPRESA_DEL_JUGADOR}/legajos/p-piloto`);
    expect(rutas).not.toContain(`empresas/${EMPRESA_DEL_JUGADOR}/canales/c-p-piloto`);
  });

  it('un miembro despide a otro: indemnización de la caja, baja del gasto, queda registrado; no a sí mismo ni a un candidato ni a alguien de afuera', () => {
    const n = partida();
    const antes = gastoMensual(fin(n));
    const r = despedirDespierto(n, EMPRESA_DEL_JUGADOR, 'p-1', 'p-piloto');
    expect(r.aplicada).toBe(true);
    expect(r.nucleo.mundo.personas['p-piloto']!.empresaId).toBeNull();
    expect(gastoMensual(fin(r.nucleo))).toBe(antes - 6_000);
    expect(fin(r.nucleo).caja).toBe(fin(n).caja - 6_000);
    expect(r.salidas.map((x) => x.tipo)).toEqual(['movimientos', 'despido']);
    expect(despedirDespierto(n, EMPRESA_DEL_JUGADOR, 'p-piloto', 'p-piloto').aplicada).toBe(false);
    expect(despedirDespierto(n, EMPRESA_DEL_JUGADOR, 'p-1', 'p-selene').aplicada).toBe(false);
    expect(despedirDespierto(n, EMPRESA_DEL_JUGADOR, 'p-selene', 'p-piloto').aplicada).toBe(false);
    expect(despedirDespierto(r.nucleo, EMPRESA_DEL_JUGADOR, 'p-1', 'p-piloto').aplicada).toBe(false);
  });

  it('no se puede despedir a quien no trabaja en la empresa', () => {
    expect(() => despedir(partida(), EMPRESA_DEL_JUGADOR, 'p-selene')).toThrow(PersonalInvalido);
    expect(() => despedir(partida(), EMPRESA_DEL_JUGADOR, 'nadie')).toThrow(PersonalInvalido);
  });
});

describe('descartar candidatos', () => {
  const conTres = () => presentar(avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo);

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
  const conCandidatos = () => presentar(avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo);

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

describe('postulantes de a uno, con frenos (N2)', () => {
  it('llegan de a uno: a los 20 minutos nadie, y con el tiempo se suman uno por vez', () => {
    const { nucleo } = publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0);
    const cuantos = (ms: number) => candidatos(avanzarMundo(nucleo, T0 + ms).nucleo).length;
    expect(cuantos(20 * 60_000)).toBe(0);
    expect(cuantos(95 * 60_000)).toBe(1); // el primero llega entre 30 y 90 minutos
    expect(nucleo.agenda.filter((e) => e.tipo === 'candidatura')).toHaveLength(1);
    const dosDias = avanzarMundo(nucleo, T0 + 2 * 24 * HORA).nucleo;
    expect(candidatos(dosDias)).toHaveLength(CANDIDATOS_POR_AVISO);
  });

  it('cada candidato llega con el estado del mercado laboral en su pedido de alta', () => {
    const final = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    const altas = (final.mundo.altasPendientes ?? []).filter((a) => a.perfil?.mercado);
    expect(altas).toHaveLength(3);
    expect(altas[0]!.perfil!.mercado).toMatchObject({ origen: 'mismo-puesto', sueldoReferencia: 6_000 });
  });

  it('el mercado: mismo puesto, si no hay los sueldos de todos, y si no hay nada la economía general', () => {
    const n = partida();
    expect(mercadoLaboral(n.mundo, 'Piloto')).toEqual({ sueldoReferencia: 6_000, origen: 'mismo-puesto', cantidad: 1 });
    expect(mercadoLaboral(n.mundo, 'Cocinero').origen).toBe('todos-los-puestos');
    const vacio = { ...n.mundo, empresas: { ...n.mundo.empresas, [EMPRESA_DEL_JUGADOR]: { ...n.mundo.empresas[EMPRESA_DEL_JUGADOR]!, finanzas: { ...n.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas, sueldos: [] } } } };
    expect(mercadoLaboral(vacio, 'Piloto')).toEqual({ sueldoReferencia: 6_000, origen: 'economia-general', cantidad: 0 });
  });

  it('freno: con tres candidatos esperando respuesta, no llega ninguno más hasta que se libere un lugar', () => {
    const tres = presentar(avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo);
    const { nucleo, avisoId } = publicarAviso(tres, EMPRESA_DEL_JUGADOR, 'Mecánico', T0 + 40 * HORA);
    const dia = avanzarMundo(nucleo, T0 + 40 * HORA + 24 * HORA).nucleo;
    expect(candidatos(dia)).toHaveLength(3);
    expect(avisosDe(dia.mundo)[avisoId]).toMatchObject({ estado: 'abierto', recibidos: 0 });
    const libre = descartarCandidato(dia, EMPRESA_DEL_JUGADOR, candidatos(dia)[0]!.id);
    const luego = avanzarMundo(libre, T0 + 40 * HORA + 2 * 24 * HORA).nucleo;
    expect(avisosDe(luego.mundo)[avisoId]!.recibidos).toBeGreaterThanOrEqual(1);
  });

  it('el aviso vence a los siete días aunque no hayan llegado todos', () => {
    const base = partida();
    const falsos = Object.fromEntries([1, 2, 3].map((i) => [`p-f${i}`, { id: `p-f${i}`, nombre: 'F', puesto: 'Piloto', empresaId: null, ubicacion: base.mundo.personas['p-piloto']!.ubicacion, candidatura: { avisoId: 'av-0', empresaId: EMPRESA_DEL_JUGADOR, sueldoPedido: 6_000 } }]));
    const lleno = { ...base, mundo: { ...base.mundo, personas: { ...base.mundo.personas, ...falsos } } };
    const { nucleo, avisoId } = publicarAviso(lleno, EMPRESA_DEL_JUGADOR, 'Mecánico', T0);
    const antes = avanzarMundo(nucleo, T0 + 6 * 24 * HORA).nucleo;
    expect(avisosDe(antes.mundo)[avisoId]!.estado).toBe('abierto');
    const despues = avanzarMundo(nucleo, T0 + 8 * 24 * HORA).nucleo;
    expect(avisosDe(despues.mundo)[avisoId]).toMatchObject({ estado: 'cerrado', recibidos: 0 });
  });

  it('un candidato sin respuesta se va a los cinco días', () => {
    const tres = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    expect(candidatos(tres)).toHaveLength(3);
    const luego = avanzarMundo(tres, T0 + 40 * HORA + 6 * 24 * HORA).nucleo;
    expect(candidatos(luego)).toHaveLength(0);
  });

  it('a un candidato que todavía no se presentó (sin sueldo pedido) no se lo puede contratar ni se lo muestra', () => {
    const n = avanzarMundo(publicarAviso(partida(), EMPRESA_DEL_JUGADOR, 'Piloto', T0).nucleo, T0 + 40 * HORA).nucleo;
    const id = candidatos(n)[0]!.id;
    expect(candidatosDe(n.mundo, EMPRESA_DEL_JUGADOR)).toHaveLength(0);
    expect(() => contratar(n, EMPRESA_DEL_JUGADOR, id)).toThrow(PersonalInvalido);
    expect(proyectar(n).some((x) => x.ruta.includes('/candidaturas/'))).toBe(false);
  });
});
