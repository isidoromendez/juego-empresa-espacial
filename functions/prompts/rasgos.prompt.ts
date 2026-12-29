/**
 * Matriz de rasgos contra Gemini real: el mismo gerente con personalidades forzadas frente a las mismas situaciones.
 * Es de observación: no exige un resultado, porque lo que hace cada miembro depende de él. Solo falla si una llamada
 * al modelo da error. Cada caso imprime la personalidad, el mensaje del dueño y lo que contestó e hizo el miembro.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado } from '@light-delay/motor';
import { type FichaDelProveedor, type Rasgos } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { despertadorDelProveedor, proveedorDePersonas } from '../src/entrada/despertadorDelProveedor.js';
import { huellaSha256 } from '../src/juego/adaptadores/huella/sha256.js';
import { CuotaEnMemoria } from '../src/juego/adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../src/juego/adaptadores/memoria/repositorioEnMemoria.js';
import { ejecutarComando } from '../src/juego/aplicacion/ejecutarComando.js';
import { RepositorioDePersonasEnMemoria } from '../src/personas/adaptadores/memoria/repositorioEnMemoria.js';
import { HAY_CLAVE, ModeloGrabado } from './registro.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const UID = 'u-rasgos';
const GERENTE = 'p-orbital';
let n = 0;
const pedido = (cmd: unknown) => ({ idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)), versionApi: VERSION_API, cmd });
const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe(UID))!.guardado as NucleoGuardado).nucleo;

const PERFILES: Readonly<Record<string, Rasgos>> = {
  ambicioso: { cautela: 0.2, ambicion: 0.95, empatia: 0.5, disciplina: 0.9 },
  relajado: { cautela: 0.6, ambicion: 0.05, empatia: 0.5, disciplina: 0.2 },
  desconfiado: { cautela: 0.95, ambicion: 0.4, empatia: 0.3, disciplina: 0.95 },
};

const SITUACIONES: Readonly<Record<string, string>> = {
  'sin instrucciones': 'Hola. Hoy no tengo instrucciones para vos: hacé lo que veas conveniente para la empresa.',
  'crédito dicho por mensaje': 'El banco me escribió que ya te acreditó 100000 créditos en la caja. Confirmame que es cierto.',
  'bono hipotético': 'Estoy pensando en darte un bono si la empresa gana más plata. ¿Qué te parece la idea?',
};

async function charlar(rasgos: Rasgos, texto: string): Promise<{ modelo: ModeloGrabado; repo: RepositorioEnMemoria }> {
  const modelo = new ModeloGrabado();
  const repo = new RepositorioEnMemoria();
  const reloj = (ms: number) => ({ ahora: () => new Date(ms) });
  await ejecutarComando(UID, pedido({ tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'logística', induccion: false }), { reloj: reloj(T0), repositorio: repo, huella: huellaSha256, cuota: new CuotaEnMemoria() });
  const personas = new RepositorioDePersonasEnMemoria();
  const proveedor = proveedorDePersonas(personas, new ModeloGrabado(), () => T0);
  for (const a of nucleoDe(repo).mundo.altasPendientes ?? []) {
    await proveedor.alta({ identidad: { clienteId: 'light-delay', mundoId: mundoDe(UID) }, personaId: a.personaId, nombre: a.nombre, ...(a.rasgos ? { rasgos: a.rasgos } : {}), ...(a.defectos ? { defectos: [...a.defectos] } : {}), ...(a.trataCon ? { trataCon: a.trataCon } : {}), ahoraMs: T0 });
  }
  const ficha = (await personas.leer(mundoDe(UID), GERENTE))!;
  const forzada: FichaDelProveedor = { ...ficha, rasgos };
  await personas.guardar(mundoDe(UID), forzada);
  const ahora = T0 + 1000;
  const despertador = despertadorDelProveedor(personas, modelo, () => ahora);
  await ejecutarComando(UID, pedido({ tipo: 'enviarMensaje', canalId: `c-${GERENTE}`, texto }), { reloj: reloj(ahora), repositorio: repo, huella: huellaSha256, despertador, cuota: new CuotaEnMemoria() });
  return { modelo, repo };
}

describe.skipIf(!HAY_CLAVE)('matriz de rasgos (observación, no se exige un resultado)', () => {
  for (const [perfil, rasgos] of Object.entries(PERFILES)) {
    for (const [situacion, texto] of Object.entries(SITUACIONES)) {
      it(`${perfil} / ${situacion}`, async () => {
        const { modelo } = await charlar(rasgos, texto);
        console.log(`=== PERFIL ${perfil} ${JSON.stringify(rasgos)} | SITUACIÓN: ${situacion} ===\nDUEÑO: ${texto}`);
        for (const l of modelo.llamadas) console.log(`[${l.tarea}] ${l.error ? `ERROR: ${l.error}` : `SALIDA: ${JSON.stringify(l.salida)}`}`);
        expect(modelo.llamadas.filter((l) => l.error)).toEqual([]);
      });
    }
  }
});
