import type { ConfigDeIALeida } from '@light-delay/modelo';
import { ErrorDeIA } from '../../puertos/errorDeIA.js';
import { mundoActual } from '../../puertos/contextoDeMundo.js';
import type { ModeloIA, PedidoIA, UsoIA } from '../../puertos/modeloIA.js';
import type { IADelJugador, RepositorioDeIA } from '../../puertos/repositorioDeIA.js';
import { ModeloGemini } from '../genkit/modeloGemini.js';
import { ModeloHttp, type Fetch } from './modeloHttp.js';
import { type Resolver, urlBaseSegura } from './urlSegura.js';

const VIGENCIA_MS = 30_000;

export interface DepsDeModeloPorJugador {
  readonly repo: RepositorioDeIA;
  /** Los administradores sin IA propia usan la de la casa (propuesta: así los mundos de prueba siguen andando). */
  readonly esAdministrador: (uid: string) => Promise<boolean>;
  readonly casa?: ModeloIA;
  readonly claveDeLaCasa?: () => string;
  readonly ahora: () => number;
  readonly resolver: Resolver;
  readonly http?: Fetch;
}

/** Los errores de las librerías (Genkit/Google) no traen un código propio: se reconocen por lo que dicen. Solo importan los que tienen que ver con la key o el crédito. */
export function codigoDeTexto(texto: string): 'invalida' | 'sin-credito' | undefined {
  if (/\b(401|403)\b|api key not valid|invalid api key|unauthenticated|permission[_ ]denied|unauthorized/i.test(texto)) return 'invalida';
  if (/\b(402|429)\b|quota|rate limit|resource[_ ]exhausted|billing|insufficient|credit/i.test(texto)) return 'sin-credito';
  return undefined;
}

const uidDe = (mundoId: string): string => (mundoId.startsWith('m-') ? mundoId.slice(2) : '');

/**
 * El modelo de IA del jugador dueño del mundo en el que se está trabajando (ver `contextoDeMundo`): cada jugador gasta sus propios tokens
 * con el proveedor y el modelo que eligió. Sin IA propia (y sin ser administrador) o con la key rechazada, no se llama a nadie: el mundo queda pausado
 * para lo que necesita IA, mientras el reloj y la economía siguen.
 */
export class ModeloPorJugador implements ModeloIA {
  private readonly cache = new Map<string, { hastaMs: number; valor: Promise<IADelJugador | null> }>();
  private readonly modelos = new Map<string, ModeloIA>();

  constructor(private readonly d: DepsDeModeloPorJugador) {}

  private async iaDe(uid: string): Promise<IADelJugador | null> {
    const ahora = this.d.ahora();
    const guardado = this.cache.get(uid);
    if (guardado && guardado.hastaMs > ahora) return guardado.valor;
    const valor = this.d.repo.leer(uid);
    this.cache.set(uid, { hastaMs: ahora + VIGENCIA_MS, valor });
    return valor;
  }

  private olvidar(uid: string): void {
    this.cache.delete(uid);
  }

  /** Qué IA le toca a ese mundo: la suya, la de la casa (administradores sin IA propia) o ninguna, con el motivo. */
  async resolver(mundoId: string): Promise<{ readonly tipo: 'jugador'; readonly ia: IADelJugador & { readonly clave: string } } | { readonly tipo: 'casa' } | { readonly tipo: 'ninguna'; readonly codigo: 'sin-clave' | 'invalida'; readonly motivo: string }> {
    const uid = uidDe(mundoId);
    if (!uid) return { tipo: 'ninguna', codigo: 'sin-clave', motivo: 'Este mundo no tiene dueño conocido.' };
    const ia = await this.iaDe(uid);
    if (!ia) {
      if (this.d.casa && (await this.d.esAdministrador(uid))) return { tipo: 'casa' };
      return { tipo: 'ninguna', codigo: 'sin-clave', motivo: 'Todavía no cargaste tu API key de IA (Ajustes → Inteligencia artificial).' };
    }
    if (ia.clave === null) return { tipo: 'ninguna', codigo: 'invalida', motivo: 'No se pudo abrir tu API key guardada: cargala de nuevo.' };
    if (ia.config.estado === 'invalida') return { tipo: 'ninguna', codigo: 'invalida', motivo: ia.config.mensaje ?? 'El proveedor rechazó tu API key: cargá una nueva.' };
    return { tipo: 'jugador', ia: { ...ia, clave: ia.clave } };
  }

  /** `true` si ese mundo puede pensar ahora (el motor lo mira antes de gastar trabajo en lecturas, decisiones y respuestas). */
  async disponible(mundoId: string): Promise<boolean> {
    return (await this.resolver(mundoId)).tipo !== 'ninguna';
  }

  /** La key de Google de ese mundo, si su IA es de Google (o la de la casa): la usa el clasificador de eventos de Gemini. */
  async claveDeGoogle(mundoId: string): Promise<string | null> {
    const r = await this.resolver(mundoId);
    if (r.tipo === 'casa') return this.d.claveDeLaCasa?.() ?? null;
    return r.tipo === 'jugador' && r.ia.config.proveedor === 'google' ? r.ia.clave : null;
  }

  private async construir(uid: string, config: ConfigDeIALeida, clave: string): Promise<ModeloIA> {
    const llave = `${uid}|${config.proveedor}|${config.modelo}|${config.baseUrl ?? ''}|${clave.slice(-6)}`;
    const hecho = this.modelos.get(llave);
    if (hecho) return hecho;
    let m: ModeloIA;
    if (config.proveedor === 'google') m = new ModeloGemini(() => clave, config.modelo);
    else if (config.proveedor === 'compatible') m = new ModeloHttp('compatible', clave, config.modelo, await urlBaseSegura(config.baseUrl ?? '', this.d.resolver), this.d.http);
    else m = new ModeloHttp(config.proveedor, clave, config.modelo, undefined, this.d.http);
    if (this.modelos.size > 200) this.modelos.clear();
    this.modelos.set(llave, m);
    return m;
  }

  async generar<T>(pedido: PedidoIA<T>): Promise<{ salida: T; uso: UsoIA }> {
    const mundoId = mundoActual();
    if (!mundoId) throw new ErrorDeIA('sin-clave', 'No se sabe de qué mundo es este pedido de IA.');
    const r = await this.resolver(mundoId);
    if (r.tipo === 'ninguna') throw new ErrorDeIA(r.codigo, r.motivo);
    if (r.tipo === 'casa') return this.d.casa!.generar(pedido);
    const uid = uidDe(mundoId);
    try {
      const modelo = await this.construir(uid, r.ia.config, r.ia.clave);
      const salida = await modelo.generar(pedido);
      if (r.ia.config.estado !== 'ok') {
        await this.d.repo.marcarEstado(uid, 'ok', undefined, this.d.ahora()).catch(() => undefined);
        this.olvidar(uid);
      }
      return salida;
    } catch (e) {
      // Se anota para que el jugador lo vea en Ajustes; solo `invalida` pausa el mundo. Una respuesta mal formada no cuenta: no es culpa de la key.
      const codigo = e instanceof ErrorDeIA ? e.codigo : codigoDeTexto((e as Error).message ?? '');
      if (codigo && codigo !== 'sin-clave' && r.ia.config.estado !== codigo) {
        await this.d.repo.marcarEstado(uid, codigo, ((e as Error).message ?? '').slice(0, 300), this.d.ahora()).catch(() => undefined);
        this.olvidar(uid);
      }
      throw e instanceof ErrorDeIA || !codigo ? e : new ErrorDeIA(codigo, (e as Error).message);
    }
  }
}
