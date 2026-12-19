import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado } from '@light-delay/motor';
import { anotarHecho, historialDe, memoriaDe } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { BandejaDeCasosEnMemoria } from '../adaptadores/memoria/bandejaEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from './configuracion.js';
import { sistemaDeLectura, usuarioParaLectura } from './contextoIA.js';
import { ejecutarComando } from './ejecutarComando.js';
import { leerMundo } from './lecturaDelMiembro.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u1';
const G = 'p-orbital';
const AHORA = T0 + 8 * MS_POR_DIA;

async function mundoConHechos(cuantos = 4) {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  const guardado = repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado;
  let h = historialDe(guardado.nucleo.mundo, G);
  for (let i = 0; i < cuantos; i++) h = anotarHecho(h, { enMs: T0 + 1000 * (i + 1), clase: i === 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
  (guardado.nucleo.mundo as { historiales?: unknown }).historiales = { [G]: h };
  return repo;
}
const lecturaVigente = () => ({ propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }, texto: 'Con Selene, mejor consultar.' }] });
const estado = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;
const deps = (modelo: ModeloFalso, cuota = new CuotaEnMemoria()) => ({ reloj: { ahora: () => new Date(AHORA) }, modelo, cuota });

describe('lectura periódica con IA', () => {
  it('lee, guarda la postura, avanza la marca y registra el uso', async () => {
    const repo = await mundoConHechos();
    const modelo = new ModeloFalso(lecturaVigente);
    expect(await leerMundo(deps(modelo), repo, huellaSha256, mundoDe(UID), AHORA)).toBe(1);
    const n = estado(repo);
    expect(memoriaDe(n.mundo, G).datos.filter((d) => d.clase === 'postura')).toHaveLength(1);
    expect(historialDe(n.mundo, G).recientes).toEqual([]);
    expect(historialDe(n.mundo, G).totales['acierto|pedidos']).toBe(3);
    expect(modelo.pedidos[0]!.tarea).toBe('lectura');
  });

  it('no le pide nada a la IA si todavía no toca (pocos hechos o poco tiempo)', async () => {
    const poco = await mundoConHechos(2);
    const modelo = new ModeloFalso(lecturaVigente);
    expect(await leerMundo(deps(modelo), poco, huellaSha256, mundoDe(UID), AHORA)).toBe(0);
    const pronto = await mundoConHechos();
    expect(await leerMundo(deps(modelo), pronto, huellaSha256, mundoDe(UID), T0 + 2 * MS_POR_DIA)).toBe(0);
    expect(modelo.pedidos).toHaveLength(0);
  });

  it('si la IA falla o no hay cupo, la marca no avanza y se reintenta después', async () => {
    const repo = await mundoConHechos();
    const roto = new ModeloFalso(() => {
      throw new Error('caído');
    });
    expect(await leerMundo(deps(roto), repo, huellaSha256, mundoDe(UID), AHORA)).toBe(0);
    expect(historialDe(estado(repo).mundo, G).recientes).toHaveLength(4);
    expect(historialDe(estado(repo).mundo, G).leidoHastaMs).toBeUndefined();
    const sinCupo = { ...deps(new ModeloFalso(lecturaVigente)), cuotaDiariaIAPorMiembro: 0 };
    expect(await leerMundo(sinCupo, repo, huellaSha256, mundoDe(UID), AHORA)).toBe(0);
    // Después, con la IA de vuelta, se lee lo mismo.
    expect(await leerMundo(deps(new ModeloFalso(lecturaVigente)), repo, huellaSha256, mundoDe(UID), AHORA + 1000)).toBe(1);
    expect(historialDe(estado(repo).mundo, G).recientes).toEqual([]);
  });

  it('una respuesta que no cumple el esquema no cambia nada', async () => {
    const repo = await mundoConHechos();
    expect(await leerMundo(deps(new ModeloFalso(() => ({ propuestas: [{ tipo: 'regalar-plata' }] }))), repo, huellaSha256, mundoDe(UID), AHORA)).toBe(0);
    expect(historialDe(estado(repo).mundo, G).recientes).toHaveLength(4);
  });

  it('una propuesta que el motor rechaza igual cierra la lectura, sin guardar nada', async () => {
    const repo = await mundoConHechos();
    const absurda = { propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', 'hace.umbral': 9_999_999 }, texto: 'x' }] };
    expect(await leerMundo(deps(new ModeloFalso(() => absurda)), repo, huellaSha256, mundoDe(UID), AHORA)).toBe(1);
    expect(memoriaDe(estado(repo).mundo, G).datos.filter((d) => d.clase === 'postura')).toEqual([]);
    expect(historialDe(estado(repo).mundo, G).recientes).toEqual([]);
  });

  it('sin modelo no hace nada', async () => {
    const repo = await mundoConHechos();
    expect(await leerMundo({ reloj: { ahora: () => new Date(AHORA) } }, repo, huellaSha256, mundoDe(UID), AHORA)).toBe(0);
  });

  it('el segundo plano la hace después de avanzar el mundo, y una pasada repetida no lee dos veces', async () => {
    const repo = await mundoConHechos();
    const modelo = new ModeloFalso(lecturaVigente);
    const r = await pasadaDelMotor(repo, huellaSha256, AHORA, { diasHibernacion: 100 }, undefined, deps(modelo));
    expect(r.lecturas).toBe(1);
    const otra = await pasadaDelMotor(repo, huellaSha256, AHORA + 60_000, { diasHibernacion: 100 }, undefined, deps(modelo));
    expect(otra.lecturas).toBe(0);
    expect(modelo.pedidos).toHaveLength(1);
  });

  it('un mundo hibernado no se lee (no gasta IA)', async () => {
    const repo = await mundoConHechos();
    const modelo = new ModeloFalso(lecturaVigente);
    const r = await pasadaDelMotor(repo, huellaSha256, AHORA + 30 * MS_POR_DIA, { diasHibernacion: 3 }, undefined, deps(modelo));
    expect(r.lecturas).toBe(0);
    expect(modelo.pedidos).toHaveLength(0);
  });

  it('lo que se le muestra a la IA: contadores y hechos nuevos, sin números de la relación; y el catálogo sale de los datos', async () => {
    const repo = await mundoConHechos();
    const u = usuarioParaLectura(estado(repo), G);
    expect(u).toContain('acierto / pedidos: 3');
    expect(u).toContain('LO QUE PASÓ DESDE LA ÚLTIMA VEZ');
    expect(u).not.toMatch(/confianza|lealtad|roces|-?\d\.\d{2}/i);
    expect(sistemaDeLectura()).toContain('familia "pedidos"');
    expect(sistemaDeLectura()).toContain('hace.nivel (consultar | aceptar-solo)');
  });

  describe('la bandeja de casos no cubiertos', () => {
    const caso = { tipo: 'caso-no-cubierto', area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' };

    it('anota el caso, y un mismo mundo cuenta una sola vez aunque se repita', async () => {
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      const repo = await mundoConHechos();
      const modelo = new ModeloFalso(() => ({ propuestas: [caso] }));
      await leerMundo({ ...deps(modelo), bandeja }, repo, huellaSha256, mundoDe(UID), AHORA);
      expect([...bandeja.casos.values()].map((x) => x.mundos)).toEqual([1]);
      expect(await bandeja.registrar({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' }, mundoDe(UID), AHORA)).toBe(false);
    });

    it('cuenta en cuántos mundos distintos apareció lo mismo, y no guarda nada que identifique', async () => {
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      for (const id of ['m-a', 'm-b', 'm-c']) await bandeja.registrar({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'otro' }, id, AHORA);
      const [guardado] = [...bandeja.casos.values()];
      expect(guardado!.mundos).toBe(3);
      expect(Object.keys(guardado!).sort()).toEqual(['actualizadoMs', 'caso', 'mundos']);
      expect(JSON.stringify([...bandeja.casos.entries()])).not.toMatch(/m-a|m-b|u1/);
    });

    it('sin bandeja, o si la bandeja falla, la lectura sigue igual', async () => {
      const repo = await mundoConHechos();
      expect(await leerMundo(deps(new ModeloFalso(() => ({ propuestas: [caso] }))), repo, huellaSha256, mundoDe(UID), AHORA)).toBe(1);
      const rota = { registrar: async () => { throw new Error('caída'); } };
      const repo2 = await mundoConHechos();
      expect(await leerMundo({ ...deps(new ModeloFalso(() => ({ propuestas: [caso] }))), bandeja: rota }, repo2, huellaSha256, mundoDe(UID), AHORA)).toBe(1);
    });

    it('tiene tope de casos distintos', async () => {
      const { MAX_CASOS_EN_BANDEJA } = await import('../puertos/bandejaDeCasos.js');
      const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
      for (let i = 0; i < MAX_CASOS_EN_BANDEJA; i++) bandeja.casos.set(`c${i}`, { caso: caso as never, mundos: 1, actualizadoMs: 0 });
      expect(await bandeja.registrar({ area: 'gente', disparador: 'persona', cambio: 'otro' }, 'm-z', AHORA)).toBe(false);
    });

    it('el prompt le dice a la IA las piezas del catálogo y que no use texto libre', () => {
      expect(sistemaDeLectura()).toContain('clima-espacial');
      expect(sistemaDeLectura()).toContain('sin texto libre');
    });
  });
});
