/** Herramienta del administrador: fuerza un imprevisto ya (tipo, objetivo y momento) para probar sus efectos sin esperar la probabilidad. */
import { type TipoDeImprevisto } from '@light-delay/activos';
import type { ProveedorDeActivos } from './proveedor.js';

export async function forzarImprevisto(prov: ProveedorDeActivos, mundoId: string, a: { readonly tipo: TipoDeImprevisto; readonly objetivoId?: string | undefined; readonly empresaId: string; readonly ahoraMs: number }): Promise<string> {
  const unidades = await prov.unidades(mundoId);
  const series = await prov.series(mundoId);
  const capaz = (u: { serieId: string }, cap: string): boolean => (series.find((s) => s.id === u.serieId)?.capacidades as readonly string[] | undefined)?.includes(cap) ?? false;
  const delJugador = unidades.filter((u) => (u.duenoId === a.empresaId || u.usuarioId === a.empresaId) && capaz(u, 'propulsion'));
  const id = `imp:forzado:${a.tipo}:${a.ahoraMs}`;
  const objetivos =
    a.tipo === 'escasez-de-combustible'
      ? unidades.filter((u) => capaz(u, 'produccion') && (!a.objetivoId || u.id === a.objetivoId)).slice(0, 1)
      : a.tipo === 'tormenta-solar'
        ? delJugador.filter((u) => !a.objetivoId || u.id === a.objetivoId)
        : delJugador.filter((u) => !a.objetivoId || u.id === a.objetivoId).slice(0, 1);
  if (!objetivos.length) return 'No hay a quién aplicárselo todavía (la empresa no tiene naves o el objetivo no existe).';
  const notas: string[] = [];
  for (const u of objetivos) {
    const nota = await prov.imprevisto(mundoId, { id: `${id}:${u.id}`, tipo: a.tipo, unidadId: u.id, enMs: a.ahoraMs, expuesta: a.tipo === 'tormenta-solar' });
    if (nota) notas.push(`${u.id}: ${nota}`);
  }
  return notas.length ? notas.join(' ') : 'No pasó nada: el imprevisto no afecta a ese objetivo.';
}
