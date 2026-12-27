import { TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';
import { describe, expect, it } from 'vitest';
import { tableroEconomico } from './tablero.js';

const org = (id: string, caja: number): Organizacion => ({ id, nombre: id, tipo: 'privada', funcion: 'empresa-del-jugador', rubro: 'x', duenoUid: null, cultura: '', caja }) as Organizacion;

describe('el tablero económico', () => {
  it('cuenta también la plata de las cuentas personales: los sueldos cobrados no se pierden', () => {
    const orgs = [org('a', TOTAL_DE_CREDITOS_DEL_MUNDO - 10_350)];
    expect(tableroEconomico(orgs).conservado).toBe(false);
    const t = tableroEconomico(orgs, 10_350);
    expect(t.conservado).toBe(true);
    expect(t.total).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
    expect(t.filas.some((f) => f.etiqueta === 'cuentas de las personas')).toBe(true);
  });
});
