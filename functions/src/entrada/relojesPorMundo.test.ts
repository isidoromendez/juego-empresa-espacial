import { mundoDe } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';
import { RelojConDesfase } from './relojDeAdministrador.js';
import { pasadasPorReloj } from './relojesPorMundo.js';

const HORA = 3_600_000;

describe('un reloj por mundo', () => {
  it('sin adelantos hay una sola pasada, con el reloj real, y le toca cualquier mundo', () => {
    const pasadas = pasadasPorReloj(relojDelSistema, []);
    expect(pasadas).toHaveLength(1);
    expect(pasadas[0]!.reloj).toBe(relojDelSistema);
    expect(pasadas[0]!.leToca('cualquiera')).toBe(true);
  });

  it('cada mundo le toca a una y solo una pasada, con su propio reloj', () => {
    const pasadas = pasadasPorReloj(relojDelSistema, [{ uid: 'adm-1', desfaseMs: 5 * HORA }, { uid: 'adm-2', desfaseMs: 40 * HORA }]);
    const mundos = [mundoDe('adm-1'), mundoDe('adm-2'), mundoDe('jugador'), mundoDe('otro'), 'm-que-no-existe'];
    for (const m of mundos) expect(pasadas.filter((p) => p.leToca(m))).toHaveLength(1);
    const delAdmin = pasadas.find((p) => p.leToca(mundoDe('adm-2')))!;
    expect(delAdmin.reloj).not.toBe(relojDelSistema);
    expect(delAdmin.reloj.ahora().getTime() - Date.now()).toBeGreaterThanOrEqual(40 * HORA - 100);
    expect(pasadas.find((p) => p.leToca(mundoDe('jugador')))!.reloj).toBe(relojDelSistema);
  });

  it('el mundo con reloj propio no le toca a la pasada del reloj real (era lo que sellaba partes con la hora vieja)', () => {
    const [real] = pasadasPorReloj(relojDelSistema, [{ uid: 'adm-1', desfaseMs: 5 * HORA }]);
    expect(real!.leToca(mundoDe('adm-1'))).toBe(false);
    expect(real!.leToca(mundoDe('jugador'))).toBe(true);
  });
});

describe('la pausa de la plataforma', () => {
  it('todos los relojes, el real y los adelantados, atrasan lo mismo: la hora del mundo no vivió el tiempo detenido', () => {
    const real = new RelojConDesfase(0, 2 * HORA);
    const pasadas = pasadasPorReloj(real, [{ uid: 'a', desfaseMs: 5 * HORA }], 2 * HORA);
    const ahora = Date.now();
    expect(Math.abs(pasadas[0]!.reloj.ahora().getTime() - (ahora - 2 * HORA))).toBeLessThan(100);
    expect(Math.abs(pasadas[1]!.reloj.ahora().getTime() - (ahora + 3 * HORA))).toBeLessThan(100);
  });

  it('la pausa no se mezcla con el desfase que se guarda del administrador', () => {
    const r = new RelojConDesfase(1000, 5000);
    expect(r.desfase).toBe(1000);
    r.sumar(500);
    expect(r.desfase).toBe(1500);
  });
});
