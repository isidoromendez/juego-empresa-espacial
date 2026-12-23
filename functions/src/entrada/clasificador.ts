import { ClasificadorConModelo } from '../juego/adaptadores/ia/clasificadorConModelo.js';
import { ClasificadorConRespaldo } from '../juego/adaptadores/ia/clasificadorConRespaldo.js';
import { ClasificadorDecision2 } from '../juego/adaptadores/ia/clasificadorDecision2.js';
import type { ClasificadorDeEventos } from '../juego/puertos/clasificadorDeEventos.js';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';

/** El clasificador de la bandeja de eventos: Gemini Decision 2 y, si falla, el modelo de lenguaje común. Usa la misma clave de AI Studio. */
export const clasificadorDeEventos = (claveApi: () => string, modelo: ModeloIA): ClasificadorDeEventos => new ClasificadorConRespaldo(new ClasificadorDecision2(claveApi), new ClasificadorConModelo(modelo));
