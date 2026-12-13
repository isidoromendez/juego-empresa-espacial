import { describe, expect, it } from 'vitest';
import type { AvisoPush, Dispositivo, Notificador, RegistroDeAvisos } from '../puertos/avisos.js';
import { TOPE_DE_AVISOS_POR_DIA, avisoDeSalida, despacharAviso, enSilencio, partesLocales } from './avisos.js';

class RegistroFalso implements RegistroDeAvisos {
  quitados: string[] = [];
  enviadosHoy = 0;
  constructor(private readonly disp: Dispositivo[] = [{ id: 'd1', token: 'T1' }], private readonly zona: string | null = 'America/Argentina/Buenos_Aires') {}
  async dispositivos() { return this.disp; }
  async quitar(_u: string, id: string) { this.quitados.push(id); }
  async zonaHoraria() { return this.zona; }
  async reservarDelDia(_u: string, _d: string, limite: number) {
    if (this.enviadosHoy >= limite) return false;
    this.enviadosHoy++;
    return true;
  }
}
class NotificadorFalso implements Notificador {
  enviados: { tokens: readonly string[]; aviso: AvisoPush }[] = [];
  constructor(private readonly invalidos: string[] = []) {}
  async enviar(tokens: readonly string[], aviso: AvisoPush) {
    this.enviados.push({ tokens, aviso });
    return { invalidos: this.invalidos };
  }
}
/** 15:00 en Buenos Aires = 18:00 UTC. */
const TARDE = Date.parse('2026-12-13T18:00:00Z');
/** 02:00 en Buenos Aires = 05:00 UTC. */
const MADRUGADA = Date.parse('2026-12-13T05:00:00Z');
const decision = { tipo: 'decision-nueva', datos: { titulo: 'Falla en el control térmico' } };

describe('avisos push', () => {
  it('una decisión nueva avisa a todos los dispositivos con el texto de plantilla', async () => {
    const n = new NotificadorFalso();
    expect(await despacharAviso({ registro: new RegistroFalso(), notificador: n }, 'm-u1', decision, TARDE)).toBe('enviado');
    expect(n.enviados[0]!.aviso.texto).toContain('Falla en el control térmico');
    expect(n.enviados[0]!.tokens).toEqual(['T1']);
  });

  it('lo que no es urgente no avisa', async () => {
    const n = new NotificadorFalso();
    expect(await despacharAviso({ registro: new RegistroFalso(), notificador: n }, 'm-u1', { tipo: 'pedido-nuevo' }, TARDE)).toBe('no-avisa');
    expect(avisoDeSalida({ tipo: 'otra-cosa' })).toBeNull();
    expect(n.enviados).toHaveLength(0);
  });

  it('de noche no manda; sin dispositivos tampoco', async () => {
    const n = new NotificadorFalso();
    expect(await despacharAviso({ registro: new RegistroFalso(), notificador: n }, 'm-u1', decision, MADRUGADA)).toBe('silencio');
    expect(await despacharAviso({ registro: new RegistroFalso([]), notificador: n }, 'm-u1', decision, TARDE)).toBe('sin-dispositivos');
    expect(n.enviados).toHaveLength(0);
  });

  it('respeta el tope diario', async () => {
    const n = new NotificadorFalso();
    const r = new RegistroFalso();
    const res: string[] = [];
    for (let i = 0; i < TOPE_DE_AVISOS_POR_DIA + 1; i++) res.push(await despacharAviso({ registro: r, notificador: n }, 'm-u1', decision, TARDE));
    expect(res.filter((x) => x === 'enviado')).toHaveLength(TOPE_DE_AVISOS_POR_DIA);
    expect(res.at(-1)).toBe('tope');
  });

  it('borra los tokens que FCM da por inválidos', async () => {
    const r = new RegistroFalso([{ id: 'd1', token: 'T1' }, { id: 'd2', token: 'T2' }]);
    await despacharAviso({ registro: r, notificador: new NotificadorFalso(['T2']) }, 'm-u1', decision, TARDE);
    expect(r.quitados).toEqual(['d2']);
  });

  it('el silencio usa la hora de la persona y una zona rara cae a la de Buenos Aires', async () => {
    expect(partesLocales(TARDE, 'America/Argentina/Buenos_Aires').hora).toBe(15);
    expect(enSilencio(23)).toBe(true);
    expect(enSilencio(7)).toBe(true);
    expect(enSilencio(8)).toBe(false);
    const n = new NotificadorFalso();
    expect(await despacharAviso({ registro: new RegistroFalso([{ id: 'd', token: 'T' }], 'Marte/Olimpo'), notificador: n }, 'm-u1', decision, TARDE)).toBe('enviado');
  });

  it('un mundo que no es de una persona no avisa', async () => {
    expect(await despacharAviso({ registro: new RegistroFalso(), notificador: new NotificadorFalso() }, 'otro', decision, TARDE)).toBe('no-avisa');
  });
});
