import { describe, expect, it } from 'vitest';
import { ORBITAL_DE_PRUEBA, SELENE_DE_PRUEBA } from './equipoDePrueba.js';
import { necesidadesDeCliente, pagoPorNecesidad } from './necesidades.js';
import type { EstadoDeCliente } from './nucleo.js';

const selene = SELENE_DE_PRUEBA.perfil;
const VIVERES = 'víveres y repuestos';
const ILMENITA = 'ilmenita refinada';
const estado = (viveres: number, ilmenita: number): EstadoDeCliente => ({ actualizadoMs: 0, kg: { [VIVERES]: viveres, [ILMENITA]: ilmenita } });

describe('necesidades con causa del cliente', () => {
  it('pide porque le quedan pocos días, y la urgencia crece a medida que se le acaba', () => {
    const hoy = necesidadesDeCliente(estado(1150, 1500), 'Selene', [], selene)[0]!;
    const peor = necesidadesDeCliente(estado(150, 1500), 'Selene', [], selene)[0]!;
    expect(hoy).toMatchObject({ bien: VIVERES, origen: 'tierra', destino: 'luna' });
    expect(hoy.causa).toMatch(/días de víveres/);
    expect(peor.urgencia).toBeGreaterThan(hoy.urgencia);
    expect(peor.venceEnMs).toBeLessThan(hoy.venceEnMs);
    expect(pagoPorNecesidad(peor.kg, peor.urgencia)).toBeGreaterThan(pagoPorNecesidad(peor.kg, 0));
  });

  it('no pide si le alcanza, ni pide dos veces lo mismo, y el tamaño sale de los topes del cliente', () => {
    expect(necesidadesDeCliente(estado(4000, 100), 'Selene', [], selene)).toHaveLength(0);
    expect(necesidadesDeCliente(estado(100, 100), 'Selene', [{ bien: VIVERES }], selene)).toHaveLength(0);
    expect(necesidadesDeCliente(estado(100, 100), 'Selene', [], { ...selene, pedidoMaxKg: 450 })[0]!.kg).toBe(450);
  });

  it('pide que le lleven lo que produce cuando el depósito se llena', () => {
    const n = necesidadesDeCliente(estado(4000, 2700), 'Selene', [], selene);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ origen: 'luna', destino: 'tierra' });
    expect(n[0]!.causa).toMatch(/depósito de ilmenita/);
  });

  it('un cliente en la Tierra usa la misma cuenta, al revés', () => {
    const p = ORBITAL_DE_PRUEBA.perfil;
    const n = necesidadesDeCliente({ actualizadoMs: 0, kg: { 'hielo lunar para propelente': 400, 'carga excedente': 2000 } }, 'Orbital Sur', [], p);
    expect(n.find((x) => x.destino === 'tierra')!.origen).toBe('luna');
    expect(n.find((x) => x.origen === 'tierra')!.destino).toBe('luna');
  });
});
