/**
 * Perillas del administrador (docs/arquitectura-activos.md, sección 0 y 4): el único mecanismo para ajustar la economía cerrada,
 * sin reglas automáticas que la corrijan. Gasto del gobierno y consumo final mueven plata con dos puntas (el total se conserva);
 * la tasa del banco es una política que el banco aplica a los préstamos nuevos. Todo es idempotente por el id de la acción.
 */
import { MAX_TASA_MENSUAL_DE_PRESTAMO, ORGANIZACION_GOBIERNO, parteDeOrganizacion } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';
import type { ProveedorDeOrganizaciones } from './proveedor.js';

export type Perilla =
  | { readonly tipo: 'gasto-publico'; readonly monto: number }
  | { readonly tipo: 'consumo-final'; readonly monto: number }
  | { readonly tipo: 'tasa-del-banco'; readonly tasaMensual: number };

const plata = (n: number): string => Math.round(n).toLocaleString('es-AR');

/** A quiénes les llega lo que se gasta: las organizaciones simuladas que venden algo (no el banco, no el consumo final ni las empresas de jugadores). */
export const destinatariasDelGasto = (orgs: readonly Organizacion[]): readonly Organizacion[] =>
  orgs.filter((o) => o.tipo === 'privada' && !['empresa-del-jugador', 'consumo-final', 'banco'].includes(o.funcion)).sort((a, b) => a.id.localeCompare(b.id));

/** Aplica una perilla y cuenta qué pasó, en una frase para el administrador. `accionId` es la clave de idempotencia. */
export async function aplicarPerilla(prov: ProveedorDeOrganizaciones, mundoId: string, perilla: Perilla, enMs: number, accionId: string): Promise<string> {
  const todas = await prov.todas(mundoId);
  if (perilla.tipo === 'tasa-del-banco') {
    if (!(perilla.tasaMensual >= 0) || perilla.tasaMensual > MAX_TASA_MENSUAL_DE_PRESTAMO) return `La tasa tiene que estar entre 0 y ${MAX_TASA_MENSUAL_DE_PRESTAMO * 100} % mensual.`;
    const banco = todas.find((o) => o.funcion === 'banco');
    if (!banco) return 'Este mundo no tiene banco.';
    await prov.ponerPolitica(mundoId, banco.id, { tasaMensualDePrestamo: perilla.tasaMensual });
    return `El banco presta ahora desde ${(perilla.tasaMensual * 100).toFixed(2)} % mensual (rige para los préstamos nuevos).`;
  }
  const origen = perilla.tipo === 'gasto-publico' ? todas.find((o) => o.id === ORGANIZACION_GOBIERNO) : todas.find((o) => o.funcion === 'consumo-final');
  const quien = perilla.tipo === 'gasto-publico' ? 'El gobierno' : 'El consumo final';
  if (!origen) return `${quien} no existe en este mundo.`;
  const pedido = Math.floor(perilla.monto);
  if (!Number.isFinite(pedido) || pedido <= 0) return 'El monto tiene que ser un entero positivo.';
  const destinos = destinatariasDelGasto(todas);
  if (!destinos.length) return 'No hay organizaciones a las que gastarles.';
  const monto = Math.min(pedido, Math.floor(origen.caja));
  if (monto < destinos.length) return `${quien} tiene ${plata(origen.caja)} créditos: no alcanza para repartir.`;
  const parte = Math.floor(monto / destinos.length);
  let movido = 0;
  for (const [i, d] of destinos.entries()) {
    const m = parte + (i === 0 ? monto - parte * destinos.length : 0);
    const r = await prov.aplicar(mundoId, { id: `perilla:${accionId}:${d.id}`, de: parteDeOrganizacion(origen.id), a: parteDeOrganizacion(d.id), monto: m, concepto: perilla.tipo === 'gasto-publico' ? 'gasto' : 'compra', enMs, nota: perilla.tipo === 'gasto-publico' ? 'Gasto público' : 'Consumo final' });
    if (r === 'aplicada') movido += m;
  }
  return `${quien} gastó ${plata(movido)} créditos repartidos entre ${destinos.length} organizaciones${movido < pedido ? ` (pediste ${plata(pedido)}; eso era lo que había)` : ''}.`;
}
