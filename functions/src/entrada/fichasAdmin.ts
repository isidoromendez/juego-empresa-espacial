import type { Firestore } from 'firebase-admin/firestore';
import type { SeccionAdmin } from '@light-delay/modelo';
import { describirRasgos, describirRelacion, estaVigente, type FichaDelProveedor } from '@light-delay/personas';
import type { FichasParaAdministracion } from '../juego/puertos/administracion.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';

const ZONA = 'America/Argentina/Buenos_Aires';
const hora = (ms: number): string => new Date(ms).toLocaleString('es-AR', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });

/**
 * Lo que el proveedor guarda de cada miembro, armado para la pantalla de administración (la ficha completa, también lo oculto:
 * rasgos, defectos y números de relación). Está acá, en `entrada`, porque conecta el módulo del juego con el del proveedor.
 */
export class FichasParaAdministracionFirestore implements FichasParaAdministracion {
  private readonly repo: RepositorioDePersonasFirestore;
  constructor(private readonly db: Firestore) {
    this.repo = new RepositorioDePersonasFirestore(db);
  }

  async secciones(mundoId: string, personaId: string, ahoraMs: number): Promise<readonly SeccionAdmin[] | undefined> {
    const f = await this.repo.leer(mundoId, personaId);
    return f ? seccionesDeLaFicha(f, ahoraMs) : undefined;
  }

  async eliminarMundo(mundoId: string): Promise<void> {
    if (!mundoId || mundoId.includes('/')) throw new Error('Id de mundo inválido.');
    // Todo lo que los proveedores guardan de ese mundo: si quedara algo, el mundo nuevo con el mismo id lo heredaría.
    for (const raiz of ['proveedorPersonas', 'proveedorOrganizaciones', 'proveedorActivos', 'respaldos']) await this.db.recursiveDelete(this.db.doc(`${raiz}/${mundoId}`));
  }
}

export function seccionesDeLaFicha(f: FichaDelProveedor, ahoraMs: number): readonly SeccionAdmin[] {
  const memoria = f.memoria.datos;
  const hechos = f.historial.recientes;
  return [
    {
      titulo: 'Ficha del proveedor: quién es',
      filas: [
        { etiqueta: 'Estado', valor: f.estado === 'activa' ? 'activa' : `terminada el ${f.terminadaEnMs ? hora(f.terminadaEnMs) : '?'}${f.motivoDeTerminacion ? ` (${f.motivoDeTerminacion})` : ''}` },
        { etiqueta: 'Creada', valor: hora(f.creadaEnMs) },
        ...(f.descripcion ? [{ etiqueta: 'Descripción', valor: f.descripcion }] : []),
        ...(f.pretension !== undefined ? [{ etiqueta: 'Pretensión salarial al presentarse', valor: `${f.pretension} créditos por mes` }] : []),
        { etiqueta: 'Rasgos (ocultos para el jugador)', valor: `${describirRasgos(f.rasgos).join('; ')}\n${JSON.stringify(f.rasgos)}` },
        { etiqueta: 'Defectos (ocultos)', valor: f.defectos.length ? f.defectos.join(', ') : 'ninguno' },
      ],
    },
    {
      titulo: 'Ficha del proveedor: relaciones',
      filas: Object.entries(f.relaciones).map(([con, r]) => ({ etiqueta: con, valor: `${describirRelacion(r).join('; ')}\n${JSON.stringify(r)}` })),
    },
    {
      titulo: `Memoria (${memoria.length} datos)`,
      filas: memoria.length
        ? memoria.map((d) => ({
            etiqueta: `${d.clase} · ${d.origen} · desde ${hora(d.desdeMs)}${d.venceMs ? ` · vence ${hora(d.venceMs)}` : ''}${estaVigente(d, ahoraMs) ? '' : ' · NO VIGENTE'} · ${d.id}`,
            valor: `${d.texto}${d.estructura ? `\n${JSON.stringify(d.estructura)}` : ''}`,
          }))
        : [{ valor: 'Sin datos en la memoria.' }],
    },
    {
      titulo: `Historial (${hechos.length} hechos recientes)`,
      filas: [
        { etiqueta: 'Totales por clase|área', valor: JSON.stringify(f.historial.totales) },
        { etiqueta: 'Por sujeto', valor: JSON.stringify(f.historial.porSujeto) },
        ...hechos.slice(-30).reverse().map((h) => ({ etiqueta: hora(h.enMs), valor: `${h.clase} · ${h.area}${h.sujeto ? ` · ${h.sujeto}` : ''}` })),
      ],
    },
    { titulo: 'Ficha del proveedor: datos crudos (JSON)', filas: [{ etiqueta: 'Ficha completa', valor: JSON.stringify(f, null, 2) }] },
  ];
}
