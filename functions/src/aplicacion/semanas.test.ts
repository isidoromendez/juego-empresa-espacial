/**
 * Simulación de semanas: el segundo plano corre cada 10 minutos durante varias semanas con reloj falso, el mundo
 * recibe pedidos y entregas solo, y la lectura usa un modelo falso que siempre propone una postura. Mira lo que
 * importa a la larga: que no se rompa nada, que los topes se respeten y que el documento del mundo no crezca sin límite.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado, historialDe, memoriaDe, MAX_RECIENTES, MAX_POSTURAS_POR_MIEMBRO } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import { BandejaDeCasosEnMemoria } from '../adaptadores/memoria/bandejaEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { MS_POR_DIA } from './configuracion.js';
import { ejecutarComando } from './ejecutarComando.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u-sim';
const G = 'p-orbital';
const SEMANAS = 8;

async function crear(repo: RepositorioEnMemoria) {
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(9)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'Sim', rubro: 'logística', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
}
const nucleo = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;

describe(`${SEMANAS} semanas con el segundo plano`, () => {
  it('no se rompe, respeta los topes y el mundo no crece sin límite', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo);
    const cuota = new CuotaEnMemoria();
    const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
    let n = 0;
    const modelo = new ModeloFalso(() => ({
      propuestas: [
        { tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': `e-${n++ % 20}`, 'hace.nivel': n % 2 ? 'consultar' : 'aceptar-solo' }, texto: 'una conclusión' },
        { tipo: 'caso-no-cubierto', area: 'riesgo', disparador: 'clima-espacial', cambio: 'otro' },
      ],
    }));
    let ahora = T0;
    let lecturas = 0;
    let pasadasConFallos = 0;
    const tamanios: number[] = [];
    for (let paso = 0; paso < SEMANAS * 7 * 24 * 6; paso++) {
      ahora += 10 * 60_000;
      const r = await pasadaDelMotor(repo, huellaSha256, ahora, { diasHibernacion: 1000 }, undefined, { reloj: { ahora: () => new Date(ahora) }, modelo, cuota, bandeja });
      lecturas += r.lecturas;
      if (r.fallidos.length) pasadasConFallos++;
      if (paso % (24 * 6) === 0) tamanios.push(JSON.stringify(nucleo(repo)).length);
    }
    const mundo = nucleo(repo).mundo;
    const h = historialDe(mundo, G);
    expect(pasadasConFallos).toBe(0);
    expect(h.recientes.length).toBeLessThanOrEqual(MAX_RECIENTES);
    expect(memoriaDe(mundo, G).datos.filter((d) => d.clase === 'postura').length).toBeLessThanOrEqual(MAX_POSTURAS_POR_MIEMBRO);
    expect(lecturas).toBeLessThanOrEqual(SEMANAS); // a lo sumo una por semana
    expect(Math.max(...tamanios)).toBeLessThan(300_000); // el documento del mundo vive en uno solo (límite de 1 MiB)
    console.log(JSON.stringify({ lecturas, hechos: h.totales, posturas: memoriaDe(mundo, G).datos.filter((d) => d.clase === 'postura').length, tamanioFinalKB: Math.round(tamanios.at(-1)! / 1024), casos: bandeja.casos.size, iaUsada: modelo.pedidos.length }));
  }, 300_000);
});
