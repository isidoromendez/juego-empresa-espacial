import { ProveedorDeOrganizaciones, type RepositorioDeOrganizaciones } from '../organizaciones/index.js';
import type { RepositorioDePersonas } from '../personas/index.js';

/** Arma el proveedor de organizaciones: la plata de las personas la mueve el proveedor de personas (cada uno en lo suyo). */
export const proveedorDeOrganizaciones = (repo: RepositorioDeOrganizaciones, personas: RepositorioDePersonas): ProveedorDeOrganizaciones =>
  new ProveedorDeOrganizaciones(repo, { mover: (mundoId, personaId, movimientoId, delta) => personas.moverSaldo(mundoId, personaId, movimientoId, delta) });
