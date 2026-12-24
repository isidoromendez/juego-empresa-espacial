import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { anotarHecho } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { conProveedorEnMemoria } from '../../entrada/personasEnMemoria.js';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import type { ModeloIA } from '../puertos/modeloIA.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { BandejaDeCasosEnMemoria } from '../adaptadores/memoria/bandejaEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from './configuracion.js';
import { ejecutarComando } from './ejecutarComando.js';
import { leerMundo } from './lecturaDelMiembro.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u1';
const G = 'p-orbital';
const AHORA = T0 + 8 * MS_POR_DIA;
const M = mundoDe(UID);
const lecturaVigente = () => ({ propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }, texto: 'Con Selene, mejor consultar.' }] });

/** Un mundo con su gerente en el proveedor, con `cuantos` hechos en su historial, y un reflexionador sobre `modelo`. */
async function mundoConHechos(modelo: ModeloFalso, cuantos = 4) {
  const base = new RepositorioEnMemoria();
  // RRHH nace del motor de miembros: sus pedidos de identidad se contestan aparte, para que `modelo` cuente solo lo que importa en cada test.
  let nacidos = 0;
  const conIdentidades: ModeloIA = {
    generar: async (pedido) => {
      if (!pedido.sistema.includes('Creá a una persona')) return modelo.generar(pedido);
      const salida = pedido.esquema.parse({ nombre: `Persona Prueba${'abcdefghij'[nacidos++ % 10]}`, descripcion: 'Una persona de prueba con una historia lo bastante larga como para pasar la validación del esquema.' });
      return { salida, uso: { modelo: 'falso', tokensEntrada: 1, tokensSalida: 1, ms: 1 } };
    },
  };
  const c = conProveedorEnMemoria(base, conIdentidades, () => AHORA);
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: c.repositorio, huella: huellaSha256 });
  const f = (await c.personas.leer(M, G))!;
  let h = f.historial;
  for (let i = 0; i < cuantos; i++) h = anotarHecho(h, { enMs: T0 + 1000 * (i + 1), clase: i === 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
  await c.personas.guardar(M, { ...f, historial: h });
  modelo.pedidos.length = 0; // las altas también le piden a la IA el interés de área: acá se cuenta lo que viene después
  return c;
}
const ficha = async (c: Awaited<ReturnType<typeof mundoConHechos>>) => (await c.personas.leer(M, G))!;
const deps = (c: Awaited<ReturnType<typeof mundoConHechos>>, cuota = new CuotaEnMemoria()) => ({ reloj: { ahora: () => new Date(AHORA) }, reflexionador: c.reflexionador, cuota });
const leer = (c: Awaited<ReturnType<typeof mundoConHechos>>, d: ReturnType<typeof deps>, ahora = AHORA) => leerMundo(d, c.repositorio, huellaSha256, M, ahora);

describe('reflexión periódica con IA, por el proveedor', () => {
  it('reflexiona, guarda la postura, avanza la marca y registra el uso', async () => {
    const modelo = new ModeloFalso(lecturaVigente);
    const c = await mundoConHechos(modelo);
    expect(await leer(c, deps(c))).toBe(1);
    const f = await ficha(c);
    expect(f.memoria.datos.filter((d) => d.clase === 'postura')).toHaveLength(1);
    expect(f.historial.recientes).toEqual([]);
    expect(f.historial.totales['acierto|pedidos']).toBe(3);
    expect(modelo.pedidos).toHaveLength(1);
  });

  it('no le pide nada a la IA si todavía no toca (pocos hechos o poco tiempo)', async () => {
    const m1 = new ModeloFalso(lecturaVigente);
    const poco = await mundoConHechos(m1, 2);
    expect(await leer(poco, deps(poco))).toBe(0);
    const m2 = new ModeloFalso(lecturaVigente);
    const pronto = await mundoConHechos(m2);
    expect(await leer(pronto, deps(pronto), T0 + 2 * MS_POR_DIA)).toBe(0);
    expect(m1.pedidos.length + m2.pedidos.length).toBe(0);
  });

  it('si la IA falla o no hay cupo, la marca no avanza y se reintenta después', async () => {
    let roto = true;
    const modelo = new ModeloFalso(() => {
      if (roto) throw new Error('caído');
      return lecturaVigente();
    });
    const c = await mundoConHechos(modelo);
    expect(await leer(c, deps(c))).toBe(0);
    expect((await ficha(c)).historial.recientes).toHaveLength(4);
    expect((await ficha(c)).historial.leidoHastaMs).toBeUndefined();
    roto = false;
    expect(await leer(c, { ...deps(c), cuotaDiariaIAPorMiembro: 0 })).toBe(0);
    // Después, con la IA de vuelta, se reflexiona sobre lo mismo.
    expect(await leer(c, deps(c), AHORA + 1000)).toBe(1);
    expect((await ficha(c)).historial.recientes).toEqual([]);
  });

  it('una respuesta que no cumple el esquema no guarda nada, pero cierra la reflexión', async () => {
    const c = await mundoConHechos(new ModeloFalso(() => ({ propuestas: [{ tipo: 'regalar-plata' }] })));
    expect(await leer(c, deps(c))).toBe(1);
    expect((await ficha(c)).memoria.datos.filter((d) => d.clase !== 'interes')).toEqual([]); // (lo único que tiene es el interés de área de su puesto)
  });

  it('una propuesta que el dominio rechaza igual cierra la reflexión, sin guardar nada', async () => {
    const absurda = { propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', 'hace.umbral': 9_999_999 }, texto: 'x' }] };
    const c = await mundoConHechos(new ModeloFalso(() => absurda));
    expect(await leer(c, deps(c))).toBe(1);
    expect((await ficha(c)).memoria.datos.filter((d) => d.clase === 'postura')).toEqual([]);
    expect((await ficha(c)).historial.recientes).toEqual([]);
  });

  it('sin reflexionador no hace nada', async () => {
    const c = await mundoConHechos(new ModeloFalso(lecturaVigente));
    expect(await leerMundo({ reloj: { ahora: () => new Date(AHORA) } }, c.repositorio, huellaSha256, M, AHORA)).toBe(0);
  });

  it('el segundo plano la hace después de avanzar el mundo, y una pasada repetida no reflexiona dos veces', async () => {
    const modelo = new ModeloFalso(lecturaVigente);
    const c = await mundoConHechos(modelo);
    const r = await pasadaDelMotor(c.repositorio, huellaSha256, AHORA, { diasHibernacion: 100 }, undefined, deps(c));
    expect(r.lecturas).toBe(1);
    const otra = await pasadaDelMotor(c.repositorio, huellaSha256, AHORA + 60_000, { diasHibernacion: 100 }, undefined, deps(c));
    expect(otra.lecturas).toBe(0);
    expect(modelo.pedidos).toHaveLength(1);
  });

  it('un mundo hibernado no reflexiona (no gasta IA)', async () => {
    const modelo = new ModeloFalso(lecturaVigente);
    const c = await mundoConHechos(modelo);
    const r = await pasadaDelMotor(c.repositorio, huellaSha256, AHORA + 30 * MS_POR_DIA, { diasHibernacion: 3 }, undefined, deps(c));
    expect(r.lecturas).toBe(0);
    expect(modelo.pedidos).toHaveLength(0);
  });

  describe('la bandeja de casos no cubiertos', () => {
    const caso = { tipo: 'caso-no-cubierto', area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' };

    it('anota el caso, y un mismo mundo cuenta una sola vez aunque se repita', async () => {
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      const c = await mundoConHechos(new ModeloFalso(() => ({ propuestas: [caso] })));
      await leer(c, { ...deps(c), bandeja } as never);
      expect([...bandeja.casos.values()].map((x) => x.mundos)).toEqual([1]);
      expect(await bandeja.registrar({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' }, M, AHORA)).toBe(false);
    });

    it('cuenta en cuántos mundos distintos apareció lo mismo, y no guarda nada que identifique', async () => {
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      for (const id of ['m-a', 'm-b', 'm-c']) await bandeja.registrar({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'otro' }, id, AHORA);
      const [guardado] = [...bandeja.casos.values()];
      expect(guardado!.mundos).toBe(3);
      expect(Object.keys(guardado!).sort()).toEqual(['actualizadoMs', 'caso', 'mundos']);
      expect(JSON.stringify([...bandeja.casos.entries()])).not.toMatch(/m-a|m-b|u1/);
    });

    it('sin bandeja, o si la bandeja falla, la reflexión sigue igual', async () => {
      const c = await mundoConHechos(new ModeloFalso(() => ({ propuestas: [caso] })));
      expect(await leer(c, deps(c))).toBe(1);
      const rota = { registrar: async () => { throw new Error('caída'); } };
      const c2 = await mundoConHechos(new ModeloFalso(() => ({ propuestas: [caso] })));
      expect(await leer(c2, { ...deps(c2), bandeja: rota } as never)).toBe(1);
    });

    it('tiene tope de casos distintos', async () => {
      const { MAX_CASOS_EN_BANDEJA } = await import('../puertos/bandejaDeCasos.js');
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      for (let i = 0; i < MAX_CASOS_EN_BANDEJA; i++) bandeja.casos.set(`c${i}`, { caso: caso as never, mundos: 1, actualizadoMs: 0 });
      expect(await bandeja.registrar({ area: 'gente', disparador: 'persona', cambio: 'otro' }, 'm-z', AHORA)).toBe(false);
    });
  });
});
