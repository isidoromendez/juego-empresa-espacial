import { mundoDe } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';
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
