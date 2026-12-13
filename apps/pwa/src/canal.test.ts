import { describe, expect, it } from 'vitest';
import { esperandoRespuesta, estadoDeMensaje, type MensajeVista, respuestaMinimaMs, segundosParaAck, textoDuracion, unirMensajes } from './canal.js';

const mio: MensajeVista = { id: 'a', de: 'jugador', texto: 'hola', txMs: 1000, rxMs: 2300, ackMs: 3600, demoraMs: 1300, visibleDesdeMs: 1000 };
const suyo: MensajeVista = { id: 'a-r', de: 'persona', texto: 'ok', txMs: 50_000, rxMs: 51_300, ackMs: 51_300, demoraMs: 1300, visibleDesdeMs: 51_300 };

describe('canal', () => {
  it('lo tuyo es TX hasta que vuelve la confirmación, y después ACK', () => {
    expect(estadoDeMensaje(mio, 2000)).toBe('TX');
    expect(estadoDeMensaje(mio, 3600)).toBe('ACK');
    expect(estadoDeMensaje(suyo, 51_300)).toBe('RX');
    expect(segundosParaAck(mio, 2000)).toBe(2);
    expect(segundosParaAck(mio, 9000)).toBe(0);
  });

  it('espera respuesta mientras el último mensaje sea tuyo', () => {
    expect(esperandoRespuesta([mio])).toBe(true);
    expect(esperandoRespuesta([mio, suyo])).toBe(false);
    expect(esperandoRespuesta([])).toBe(false);
  });

  it('respuesta mínima = ida y vuelta de la luz', () => {
    expect(respuestaMinimaMs([mio])).toBe(2600);
    expect(respuestaMinimaMs([])).toBeNull();
  });

  it('une sin repetir y ordena por llegada', () => {
    expect(unirMensajes([suyo], [mio, suyo]).map((m) => m.id)).toEqual(['a', 'a-r']);
  });

  it('duraciones legibles', () => {
    expect(textoDuracion(800)).toBe('800 ms');
    expect(textoDuracion(2600)).toBe('2,6 s');
    expect(textoDuracion(125_000)).toBe('2 min 05 s');
  });
});
