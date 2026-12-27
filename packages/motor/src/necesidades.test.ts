import { describe, expect, it } from 'vitest';
import { DIAS_DE_AVISO, ESTADO_INICIAL_DE_SELENE, PERFIL_DE_ORBITAL, necesidadesDeCliente, pagoPorNecesidad } from './necesidades.js';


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

describe('Orbital Sur pide con la misma cuenta que Selene (no es un caso aparte)', () => {
  const e0 = PERFIL_DE_ORBITAL.inicial(0);
  it('lo que gasta le llega desde la Luna y lo que acumula lo manda a la Luna, con su propia causa', () => {
    const justo = { ...e0, consumo: { ...e0.consumo, kg: 400 }, produccion: { ...e0.produccion, kg: 2000 } };
    const n = necesidadesDeCliente(justo, 'Orbital Sur', [], PERFIL_DE_ORBITAL);
    const trae = n.find((x) => x.destino === 'tierra')!;
    const lleva = n.find((x) => x.origen === 'tierra')!;
    expect(trae.origen).toBe('luna');
    expect(trae.causa).toMatch(/Orbital Sur le quedan unos \d+ días de propelente/);
    expect(lleva.destino).toBe('luna');
    expect(lleva.causa).toMatch(/depósito de carga excedente de Orbital Sur/);
  });
  it('no repite lo que ya tiene en marcha', () => {
    const justo = { ...e0, consumo: { ...e0.consumo, kg: 400 } };
    expect(necesidadesDeCliente(justo, 'Orbital Sur', [{ origen: 'luna', destino: 'tierra' }], PERFIL_DE_ORBITAL).some((x) => x.destino === 'tierra')).toBe(false);
  });
});
