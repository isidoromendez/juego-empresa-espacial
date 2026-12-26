import { expect, it } from 'vitest';
import { Funcion } from '@light-delay/contrato';
import { catalogoDelPedido } from './accionesDelMundo.js';
import { catalogoDeCharla } from './charla.js';

it('toda función del catálogo cumple el contrato (descripción ≤ 300)', () => {
  for (const f of [...catalogoDeCharla('Responsable de RRHH'), ...catalogoDelPedido(true)]) expect(Funcion.safeParse(f).success, f.nombre).toBe(true);
});
