import { describe, expect, it } from 'vitest';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';
import { escribirACompaneroDespierto } from './companeros.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';

const nucleo = crearPartida({ semilla: 7, ahoraMs: 1_800_000_000_000, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const miembros = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === EMPRESA_DEL_JUGADOR && !p.candidatura);

describe('escribirACompaneroDespierto', () => {
  it('manda un evento dirigido al compañero', () => {
    const [a, b] = miembros;
    const r = escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a!.id, b!.id, 'Falta combustible en la nave');
    expect(r.aplicada).toBe(true);
    expect(r.salidas[0]?.datos).toMatchObject({ paraPersonaId: b!.id, empresaId: EMPRESA_DEL_JUGADOR });
    expect(String(r.salidas[0]?.datos['texto'])).toContain('Falta combustible');
  });
  it('rechaza escribirse a uno mismo y a gente de afuera', () => {
    const a = miembros[0]!.id;
    expect(escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a, a, 'hola').aplicada).toBe(false);
    expect(escribirACompaneroDespierto(nucleo, EMPRESA_DEL_JUGADOR, a, 'no-existe', 'hola').aplicada).toBe(false);
  });
});
