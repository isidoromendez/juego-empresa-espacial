import { describe, expect, it } from 'vitest';
import { DIAS_DE_AVISO, ESTADO_INICIAL_DE_SELENE, necesidadesDeCliente, pagoPorNecesidad } from './necesidades.js';


describe('necesidades con causa del cliente', () => {
  const e0 = ESTADO_INICIAL_DE_SELENE(0);

  it('pide víveres porque le quedan pocos días, y la urgencia crece a medida que se le acaban', () => {
    const hoy = necesidadesDeCliente(e0, 'Selene', []).find((n) => n.destino === 'luna')!;
    const peor = necesidadesDeCliente({ ...e0, consumo: { ...e0.consumo, kg: 150 } }, 'Selene', []).find((n) => n.destino === 'luna')!;
    expect(hoy.causa).toMatch(/días de víveres/);
    expect(peor.urgencia).toBeGreaterThan(hoy.urgencia);
    expect(peor.venceEnMs).toBeLessThan(hoy.venceEnMs);
    expect(pagoPorNecesidad(peor.kg, peor.urgencia)).toBeGreaterThan(pagoPorNecesidad(peor.kg, 0));
  });

  it('no pide si le alcanza, ni pide dos veces lo mismo', () => {
    const sobrado = { ...e0, consumo: { ...e0.consumo, kg: 4000 }, produccion: { ...e0.produccion, kg: 100 } };
    expect(necesidadesDeCliente(sobrado, 'Selene', [])).toHaveLength(0);
    expect(necesidadesDeCliente(e0, 'Selene', [{ origen: 'tierra', destino: 'luna' }]).some((n) => n.destino === 'luna')).toBe(false);
    expect(DIAS_DE_AVISO).toBeGreaterThan(0);
  });

  it('pide que le lleven lo que produce cuando el depósito se llena', () => {
    const lleno = { ...e0, consumo: { ...e0.consumo, kg: 4000 }, produccion: { ...e0.produccion, kg: 2700 } };
    const n = necesidadesDeCliente(lleno, 'Selene', []);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ origen: 'luna', destino: 'tierra' });
    expect(n[0]!.causa).toMatch(/depósito de ilmenita/);
  });
});
