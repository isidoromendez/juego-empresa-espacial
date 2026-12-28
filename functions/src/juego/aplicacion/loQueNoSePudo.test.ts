import { crearPartida, despertadoresDe, pedirPrestamoDespierto } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { conAvisoDeLoQueNoSePudo } from './loQueNoSePudo.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');

describe('lo que no se pudo hacer', () => {
  it('si el banco rechaza el préstamo, el miembro se despierta con el motivo; si se pudo, se despierta con el aviso de que está en marcha', () => {
    const n = crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' });
    const asistente = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador')!;
    const rechazado = pedirPrestamoDespierto(n, 'e-jugador', asistente.id, 5_000_000, 0.005, [], T0);
    expect(rechazado.aplicada).toBe(false);
    const con = conAvisoDeLoQueNoSePudo(n, asistente.id, rechazado, T0);
    const notas = JSON.stringify(despertadoresDe(con, asistente.id));
    expect(notas).toContain('El banco no presta tanto');
    const bien = pedirPrestamoDespierto(n, 'e-jugador', asistente.id, 1, 0.005, [], T0);
    // Si se pudo, también se despierta: ahí cuenta cómo salió de verdad.
    expect(JSON.stringify(despertadoresDe(conAvisoDeLoQueNoSePudo(n, asistente.id, bien, T0), asistente.id))).toContain('Ya se hizo o está en marcha');
  });

  it('el seguimiento le recuerda lo que el jefe pidió, para que siga con el resto de los pasos', () => {
    const n = crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' });
    const asistente = Object.values(n.mundo.personas).find((p) => p.empresaId === 'e-jugador')!;
    const bien = pedirPrestamoDespierto(n, 'e-jugador', asistente.id, 1, 0.005, [], T0);
    const notas = JSON.stringify(despertadoresDe(conAvisoDeLoQueNoSePudo(n, asistente.id, bien, T0, 'Alquilá una nave y después publicá el aviso para el piloto.'), asistente.id));
    expect(notas).toContain('publicá el aviso para el piloto');
    expect(notas).toContain('hacelo ahora');
  });
});
