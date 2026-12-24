import { type EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';
import { z } from 'zod';
import type { ClasificadorDeEventos } from '../../puertos/clasificadorDeEventos.js';

export const MODELO_DECISION_POR_DEFECTO = 'gemini-decision-2';
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const PLAZO_MS = 10_000;

const Respuesta = z.object({ answers: z.record(z.string(), z.object({ noul: z.number().min(0).max(1) })) });

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** El texto que se le muestra al modelo: el evento, tal como lo cuenta el registro. */
const textoDelEvento = (e: EntradaDeClasificar['evento']): string => `Evento (${e.tipo}${e.estado ? `, ${e.estado}` : ''}): ${e.texto}`;

/**
 * Gemini Decision 2 (API de decisiones, en Preview): un modelo hecho para clasificar. Se le da el evento una sola vez y una
 * pregunta de sí o no por cada interés; contesta la probabilidad de "sí" de cada una, en unos 170 ms y sin generar texto.
 * Anda con la misma clave de AI Studio que ya usa el resto (probado el 20/12/2026). La ruta, el cuerpo y la respuesta salen
 * del cliente oficial de Google; lo único propio es el texto de las preguntas. Cualquier falla se propaga: el router decide qué hacer.
 */
export class ClasificadorDecision2 implements ClasificadorDeEventos {
  constructor(
    private readonly claveApi: () => string,
    private readonly modelo: string = MODELO_DECISION_POR_DEFECTO,
    private readonly http: Fetch = (url, init) => fetch(url, init),
  ) {}

  async clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar> {
    const questions = Object.fromEntries(entrada.intereses.map((i) => [i.id, { type: 'noul', instructions: `Una persona del equipo tiene este interés permanente en el trabajo: ${i.texto} ¿El evento trata de algo que le toca, le interesa o le conviene saber?` }]));
    const r = await this.http(URL_BASE, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.claveApi() },
      body: JSON.stringify({ model: this.modelo, input: textoDelEvento(entrada.evento), questions }),
      signal: AbortSignal.timeout(PLAZO_MS),
    });
    if (!r.ok) throw new Error(`Decision 2 respondió ${r.status}`);
    const { answers } = Respuesta.parse(await r.json());
    return SalidaDeClasificar.parse({ puntajes: Object.fromEntries(entrada.intereses.map((i) => [i.id, answers[i.id]?.noul ?? 0])) });
  }
}
