/**
 * Simulación del criterio del dueño: le dice al gerente (por chat, con modelo falso) que acepte solo hasta el umbral
 * y se deja correr el segundo plano varias semanas. El gerente se despierta con un despertador falso que respeta
 * ese criterio como lo haría una persona sensata (la decisión real es de la IA); lo que se prueba es la cañería
 * completa: revisión, despertar, validación del motor y aplicación. Mira qué pasó con cada pedido según su pago.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado, pedidosDe } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import { BandejaDeCasosEnMemoria } from '../adaptadores/memoria/bandejaEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { ejecutarComando } from './ejecutarComando.js';
import type { Despertador } from '../puertos/despertador.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u-crit';
const SEMANAS = 4;

describe.each([60_000, 45_000])('criterio de monto del dueño (%i), en semanas simuladas', (UMBRAL) => {
  it('el gerente solo acepta por su cuenta los pedidos que no pasan el umbral', async () => {
    const repo = new RepositorioEnMemoria();
    const reloj = { ahora: () => new Date(T0) };
    await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(7)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'Crit', rubro: 'logística', induccion: false } }, { reloj, repositorio: repo, huella: huellaSha256 });
    const modeloChat = new ModeloFalso(() => ({ texto: 'Dale, jefe.', propuestas: [{ tipo: 'guardar-criterio', texto: 'Aceptar solo pedidos de hasta 60.000 créditos sin consultar', pagoMaximoSinConsultar: UMBRAL }] }));
    await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_001, new Uint8Array(10).fill(8)), versionApi: VERSION_API, cmd: { tipo: 'enviarMensaje', canalId: 'c-p-orbital', texto: 'Aceptá solo hasta 60 mil sin consultarme' } }, { reloj, repositorio: repo, huella: huellaSha256, modelo: modeloChat });

    const cuota = new CuotaEnMemoria();
    const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
    const modelo = new ModeloFalso(() => ({ propuestas: [] }));
    let ahora = T0;
    const despertador: Despertador = {
      despertar: (e) => {
        const texto = e.novedades[0]!.texto;
        const nave = /\((a-[\w-]+)\)/.exec(texto);
        if (nave) return Promise.resolve({ idempotencia: e.idempotencia, accion: { funcion: 'esperar-carga', argumentos: { activoId: nave[1]! } } });
        const pago = Number(/paga (\d+) créditos/.exec(texto)![1]);
        const id = /pedido (ped-[\w-]+)/.exec(texto)![1]!;
        return Promise.resolve(pago <= UMBRAL ? { idempotencia: e.idempotencia, accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: id } } } : { idempotencia: e.idempotencia, preguntaAlDueno: { pregunta: `Paga ${pago}, ¿lo tomo?` } });
      },
    };
    const vistos = new Map<string, { pago: number; estados: Set<string> }>();
    for (let paso = 0; paso < SEMANAS * 7 * 24 * 6; paso++) {
      ahora += 10 * 60_000;
      await pasadaDelMotor(repo, huellaSha256, ahora, { diasHibernacion: 1000 }, undefined, { reloj: { ahora: () => new Date(ahora) }, modelo, cuota, bandeja }, { reloj: { ahora: () => new Date(ahora) }, cuota, despertador });
      const mundo = (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo.mundo;
      for (const p of Object.values(pedidosDe(mundo))) {
        const v = vistos.get(p.id) ?? { pago: p.pago, estados: new Set<string>() };
        v.estados.add(p.estado);
        vistos.set(p.id, v);
      }
    }
    const resumen = [...vistos.entries()].map(([id, v]) => ({ id, pago: v.pago, estados: [...v.estados] }));
    const aceptados = resumen.filter((r) => r.estados.includes('en-curso'));
    expect(resumen.length).toBeGreaterThan(0);
    expect(aceptados.length).toBeGreaterThan(0); // con una sola nave no entran todos, pero alguno sí
    expect(aceptados.every((r) => r.pago <= UMBRAL)).toBe(true); // nunca acepta solo uno que lo supera
    // lo que está por encima del umbral no lo acepta nadie: o espera al dueño o vence
    expect(resumen.filter((r) => r.pago > UMBRAL).every((r) => !r.estados.includes('en-curso'))).toBe(true);
  }, 300_000);
});
