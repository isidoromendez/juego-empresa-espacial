import { type EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';
import type { ClasificadorDeEventos } from '../../puertos/clasificadorDeEventos.js';
import type { ModeloIA } from '../../puertos/modeloIA.js';

const SISTEMA =
  'Sos un clasificador. Te doy un evento que pasó en una empresa y una lista de intereses, cada uno con un id y lo que le importa a un miembro del equipo. ' +
  'Para cada interés decidí qué tan probable es que el evento le importe: 0 es que no tiene nada que ver y 1 es que es justo lo que esperaba. ' +
  'No inventes: juzgá solo por lo que dice el evento y lo que dice el interés.';
const FORMATO = 'Contestá SOLO con un objeto JSON válido, sin texto alrededor, con esta forma: {"puntajes": {"<id del interés>": número entre 0 y 1}}. Incluí todos los ids.';

/** El clasificador hecho con el modelo de lenguaje común, con salida estructurada. Más lento y caro que Decision 2: va de respaldo y para comparar. */
export class ClasificadorConModelo implements ClasificadorDeEventos {
  constructor(private readonly modelo: ModeloIA) {}

  async clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar> {
    const e = entrada.evento;
    const usuario = [`Evento (${e.tipo}${e.estado ? `, ${e.estado}` : ''}): ${e.texto}`, '', 'Intereses:', ...entrada.intereses.map((i) => `- ${i.id}: ${i.texto}`)].join('\n');
    const r = await this.modelo.generar({ tarea: 'lectura', sistema: SISTEMA, usuario, esquema: SalidaDeClasificar, limiteTokensSalida: 20 + 12 * entrada.intereses.length, formatoJson: FORMATO });
    return SalidaDeClasificar.parse({ puntajes: Object.fromEntries(entrada.intereses.map((i) => [i.id, r.salida.puntajes[i.id] ?? 0])) });
  }
}
