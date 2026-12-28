import { Funcion } from '@light-delay/contrato';
import { EMPRESA_DEL_JUGADOR, agendarDespertadorPropio, crearPartida } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { catalogoDeCharla, FUNCION_GASTAR as GASTAR_DE_CHARLA } from './charla.js';
import { DATOS_QUE_NECESITA, FUNCION_GASTAR, datosParaDecidir, gruposParaDecidir } from './datosParaDecidir.js';
import * as todasLasDelMundo from './accionesDelMundo.js';
import * as todasLasDeCharla from './charla.js';
import { accionesParaEntidades, catalogoDelPedido } from './accionesDelMundo.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const nucleo = () => crearPartida({ semilla: 7, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y'});

describe('datos para decidir', () => {
  it('cada grupo aparece una sola vez y siempre en el mismo orden, sin importar el orden de las funciones', () => {
    expect(gruposParaDecidir(['publicar-aviso', 'contratar', 'gastar'])).toEqual(['finanzas', 'equipo', 'avisos', 'pedidos']);
    expect(gruposParaDecidir(['gastar', 'contratar', 'publicar-aviso'])).toEqual(['finanzas', 'equipo', 'avisos', 'pedidos']);
    expect(gruposParaDecidir(['informe-del-candidato'])).toEqual(['avisos']);
    expect(gruposParaDecidir(['una-funcion-que-no-existe'])).toEqual([]);
  });

  it('cuenta hechos de la empresa: caja, gasto y tope de contratación, equipo, avisos, naves y pedidos', () => {
    const n = nucleo();
    const textos = datosParaDecidir(n, EMPRESA_DEL_JUGADOR, T0, ['contratar', 'aceptar-pedido', 'publicar-aviso']);
    const todo = textos.join('\n');
    expect(todo).toMatch(/^FINANZAS: hay \d+ créditos en caja y el gasto mensual \(sueldos y alquileres\) es \d+/m);
    expect(todo).toContain('exige que la caja cubra un mes de gastos');
    expect(todo).toMatch(/EQUIPO: .*En la última semana se contrató a 0 personas \(el sistema permite hasta 5 por semana\)/);
    expect(todo).toContain('AVISOS: no hay avisos abiertos. Candidatos esperando una respuesta: ninguno.');
    expect(todo).toMatch(/RECURSOS: naves: .*Gente libre para pilotear: /);
    expect(todo).toContain('PEDIDOS: no hay pedidos abiertos.');
    expect(textos.length).toBeGreaterThanOrEqual(5);
  });

  it('no cuenta rasgos ni defectos de nadie', () => {
    const todo = datosParaDecidir(nucleo(), EMPRESA_DEL_JUGADOR, T0, Object.keys(DATOS_QUE_NECESITA)).join('\n');
    expect(todo).not.toMatch(/temerario|rencoroso|desorganizado|vanidoso|mentiroso|impuntual|personalidad|defecto/i);
  });

  it('toda función del miembro que el juego ofrece declara qué datos necesita', () => {
    const n = nucleo();
    const ofrecidas = [
      ...catalogoDeCharla(),
      ...catalogoDelPedido(true),
      ...accionesParaEntidades(n, EMPRESA_DEL_JUGADOR, [], T0, { enCharla: true }).catalogo,
    ].map((f) => f.nombre);
    expect(ofrecidas.length).toBeGreaterThanOrEqual(3);
    // Y toda constante FUNCION_* que exporten los módulos que arman acciones.
    ofrecidas.push(...Object.entries({ ...todasLasDelMundo, ...todasLasDeCharla }).filter(([k]) => k.startsWith('FUNCION_')).map(([, v]) => String(v)));
    for (const nombre of ofrecidas) expect(Object.keys(DATOS_QUE_NECESITA), `falta declarar los datos de "${nombre}"`).toContain(nombre);
    expect(GASTAR_DE_CHARLA).toBe(FUNCION_GASTAR);
  });

  it('se le suman a lo que se le cuenta por la bandeja: el catálogo que se ofrece trae sus datos y se ven una sola vez', () => {
    const n = nucleo();
    const a = accionesParaEntidades(n, EMPRESA_DEL_JUGADOR, [], T0, { enCharla: true });
    expect(a.catalogo.map((f) => f.nombre)).toEqual(expect.arrayContaining(['publicar-aviso', 'despedir', 'escribir-al-contacto', 'pedir-prestamo', 'aceptar-pedido', 'gastar']));
    expect(a.datos.map((d) => d.split(':')[0])).toEqual(['FINANZAS', 'EQUIPO', 'AVISOS', 'RECURSOS', 'PEDIDOS', 'DESPIDOS', 'CONTACTOS']);
  });

  it('todo el catálogo que se ofrece en la charla pasa el contrato del proveedor (descripciones de hasta 300 caracteres)', () => {
    const a = accionesParaEntidades(nucleo(), EMPRESA_DEL_JUGADOR, [], T0, { enCharla: true });
    for (const f of a.catalogo) expect(Funcion.safeParse(f).success, f.nombre).toBe(true);
  });

  it('los candidatos (con su id, lo que piden y el informe) le llegan a cualquier miembro que pueda decidir sobre ellos, no a un id fijo', () => {
    const n = nucleo();
    const conCandidato = {
      ...n,
      mundo: { ...n.mundo, personas: { ...n.mundo.personas, 'p-c-1': { id: 'p-c-1', nombre: 'Valentina Paz', puesto: 'Piloto', empresaId: null, ubicacion: n.mundo.personas['p-1']!.ubicacion, candidatura: { avisoId: 'av-1', empresaId: EMPRESA_DEL_JUGADOR, sueldoPedido: 7_000, informe: 'Me cayó bien.' } } } },
    } as ReturnType<typeof nucleo>;
    const texto = datosParaDecidir(conCandidato, EMPRESA_DEL_JUGADOR, T0, ['informe-del-candidato']).join(' ');
    expect(texto).toContain('Valentina Paz (p-c-1; piloto; pide 7000 por mes; informe escrito: "Me cayó bien.")');
  });

  it('cada persona ve sus propios compromisos (las notas de sus despertadores) con cualquier función; los de otro no', () => {
    const n = nucleo();
    const { nucleo: con } = agendarDespertadorPropio(n, 'p-1', EMPRESA_DEL_JUGADOR, T0 + 5 * 3_600_000, T0, T0, 'Avisarle al jefe cuando llegue la nave');
    const suyos = datosParaDecidir(con, EMPRESA_DEL_JUGADOR, T0, ['gastar'], 'p-1');
    expect(suyos[0]).toContain('COMPROMISOS: te anotaste para acordarte: "Avisarle al jefe cuando llegue la nave"');
    expect(suyos[0]).toContain('avisale a tu jefe o jefa');
    expect(datosParaDecidir(con, EMPRESA_DEL_JUGADOR, T0, ['gastar'], 'p-orbital').some((d) => d.startsWith('COMPROMISOS'))).toBe(false);
    expect(datosParaDecidir(con, EMPRESA_DEL_JUGADOR, T0 + 6 * 3_600_000, ['gastar'], 'p-1').some((d) => d.startsWith('COMPROMISOS'))).toBe(false); // ya venció: no es un compromiso a futuro
  });

  it('una tarea sumada a otro despertador se ve con la hora a la que se despierta y con la que la había pedido', () => {
    const n = nucleo();
    const uno = agendarDespertadorPropio(n, 'p-1', EMPRESA_DEL_JUGADOR, T0 + 5 * 3_600_000, T0, T0, 'Mirar los informes');
    const { nucleo: con } = agendarDespertadorPropio(uno.nucleo, 'p-1', EMPRESA_DEL_JUGADOR, T0 + 5 * 3_600_000 + 60_000, T0, T0, 'Avisarle al jefe');
    const texto = datosParaDecidir(con, EMPRESA_DEL_JUGADOR, T0, ['gastar'], 'p-1')[0]!;
    expect(texto).toContain('"Mirar los informes"');
    expect(texto).toContain('"Avisarle al jefe" (te despiertan el');
    expect(texto).toContain('lo habías pedido para el');
  });
});
