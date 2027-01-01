/**
 * El proveedor de activos (docs/arquitectura-activos.md, secciones 1.1 y 2): dueño de lo que un activo es. Genera series y
 * unidades al crear el mundo (a partir de parámetros físicos), lleva los traspasos y el combustible de cada tanque y dice,
 * para el motor, cómo es físicamente una unidad. No conoce el juego: habla con el contrato.
 */
import { nuevoAzar } from '@light-delay/comun';
import { type FisicaDeActivo, unidadInicialDe, ORGANIZACION_ARRENDADOR_DE_NAVES } from '@light-delay/contrato';
import { type OrganizacionParaActivos, type TipoDeImprevisto, diaDe, efectoDeImprevisto, elegirEntre, fallasDeUnUso, conAverias, serieConFallas, imprevistosNaturalesDelDia, producido, type Serie, type Unidad, generarActivosDelMundo, generarUnidad } from '@light-delay/activos';
import type { RepositorioDeActivos, ResultadoDeCombustible } from '../puertos/repositorioDeActivos.js';

export class ProveedorDeActivos {
  constructor(private readonly repo: RepositorioDeActivos) {}

  /** Genera los activos del mundo si no existen y le da su nave inicial a cada empresa de jugador que falte. Idempotente. */
  async asegurarMundo(mundoId: string, semilla: number, organizaciones: readonly OrganizacionParaActivos[], empresasDeJugador: readonly string[], enMs: number): Promise<void> {
    const azar = nuevoAzar(semilla ^ 0x5a5a5a5a);
    if (!(await this.repo.existeElMundo(mundoId))) {
      const m = generarActivosDelMundo({ organizaciones, azar, enMs });
      await this.repo.crearSiFaltan(mundoId, m.series, m.unidades);
    }
    // La nave inicial de cada jugador: una unidad usada de la serie más barata, del arrendador (el alquiler de siempre).
    const series = await this.repo.series(mundoId);
    const barata = series.filter((s) => s.capacidades.includes('propulsion') && s.precioDeLista > 0 && s.astilleroId.startsWith('o-astillero')).sort((a, b) => a.precioDeLista - b.precioDeLista)[0];
    if (!barata) return;
    for (const empresaId of empresasDeJugador) {
      const id = unidadInicialDe(empresaId);
      if (await this.repo.unidad(mundoId, id)) continue;
      // Nace con el tanque lleno: el combustible de arranque se crea con el mundo, igual que la plata.
      const u = { ...generarUnidad({ id, serie: barata, duenoId: ORGANIZACION_ARRENDADOR_DE_NAVES, enMs, usada: true, azar: nuevoAzar(semilla ^ hash(id)) }).unidad, combustibleKg: barata.tanqueKg };
      await this.repo.crearSiFaltan(mundoId, [], [u]);
      // Es un alquiler: la usa la empresa (así los imprevistos y las herramientas del administrador la cuentan como suya).
      await this.repo.asignarUsuario(mundoId, id, empresaId, { enMs, tipo: 'traspaso', nota: 'alquiler inicial' });
    }
  }

  /** Lo físico de una unidad, tal cual es hoy, para que el motor lo conozca. */
  async fisicaDe(mundoId: string, unidadId: string): Promise<FisicaDeActivo | undefined> {
    const u = await this.repo.unidad(mundoId, unidadId);
    const s = u ? await this.repo.serie(mundoId, u.serieId) : undefined;
    return u && s ? aFisica(s, u) : undefined;
  }

  unidadesDe(mundoId: string, duenoId: string): Promise<readonly Unidad[]> {
    return this.repo.unidades(mundoId).then((us) => us.filter((u) => u.duenoId === duenoId));
  }
  series(mundoId: string): Promise<readonly Serie[]> {
    return this.repo.series(mundoId);
  }
  unidad(mundoId: string, id: string): Promise<Unidad | undefined> {
    return this.repo.unidad(mundoId, id);
  }
  unidades(mundoId: string): Promise<readonly Unidad[]> {
    return this.repo.unidades(mundoId);
  }

  /** Pasa una unidad a otro dueño (compra, venta, alquiler). Idempotente. */
  traspasar(mundoId: string, unidadId: string, nuevoDuenoId: string, enMs: number, nota: string): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    return this.repo.traspasar(mundoId, unidadId, nuevoDuenoId, { enMs, tipo: 'traspaso', nota });
  }

  /** La unidad pasa a ser usada por otra organización sin cambiar de dueña (alquiler). Idempotente. */
  usar(mundoId: string, unidadId: string, usuarioId: string | undefined, enMs: number, nota: string): Promise<'aplicado' | 'ya-estaba' | 'no-existe'> {
    return this.repo.asignarUsuario(mundoId, unidadId, usuarioId, { enMs, tipo: 'traspaso', nota });
  }

  /** Suma o resta combustible al tanque de una unidad (la carga y el quemado son esto). Idempotente por `movimientoId`. */
  async moverCombustible(mundoId: string, unidadId: string, movimientoId: string, deltaKg: number): Promise<ResultadoDeCombustible> {
    const u = await this.repo.unidad(mundoId, unidadId);
    const s = u ? await this.repo.serie(mundoId, u.serieId) : undefined;
    if (!u || !s) return 'no-existe';
    return this.repo.moverCombustible(mundoId, unidadId, movimientoId, deltaKg, s.tanqueKg);
  }

  /** Pone al día la producción de un productor hasta `ahoraMs` y devuelve cuánto produjo. Idempotente por instante. */
  async producirHasta(mundoId: string, productorUnidadId: string, ahoraMs: number): Promise<number> {
    const u = await this.repo.unidad(mundoId, productorUnidadId);
    const s = u ? await this.repo.serie(mundoId, u.serieId) : undefined;
    if (!u || !s || !s.capacidades.includes('produccion') || ahoraMs <= (u.produccionAlMs ?? ahoraMs)) return 0;
    const kg = producido({ serie: s, unidad: u, ahoraMs });
    const r = await this.repo.producir(mundoId, productorUnidadId, `prod:${productorUnidadId}:${ahoraMs}`, kg, ahoraMs);
    return r === 'aplicado' ? kg : 0;
  }

  /**
   * Aplica un imprevisto a una unidad (idempotente por `id`). `expuesta`: la nave está en viaje (la tormenta pega más fuerte).
   * Devuelve qué le pasó, o `undefined` si no le afecta.
   */
  async imprevisto(mundoId: string, a: { readonly id: string; readonly tipo: TipoDeImprevisto; readonly unidadId: string; readonly enMs: number; readonly expuesta?: boolean }): Promise<string | undefined> {
    const u = await this.repo.unidad(mundoId, a.unidadId);
    const s = u ? await this.repo.serie(mundoId, u.serieId) : undefined;
    if (!u || !s) return undefined;
    const efecto = efectoDeImprevisto(a.tipo, u, s, a.enMs, a.expuesta ?? false);
    if (!efecto) return undefined;
    const { nota, averia, ...cambios } = efecto;
    const idDeIncidente = averia?.id ?? a.id;
    const r = await this.repo.transformar(mundoId, a.unidadId, a.id, (x) => {
      const con = averia ? conAverias(x, [averia], a.enMs) : { ...x, historial: [...x.historial, { id: idDeIncidente, enMs: a.enMs, tipo: 'imprevisto' as const, nota }] };
      return { ...con, ...cambios };
    });
    return r === 'aplicado' ? nota : undefined;
  }

  /**
   * Los imprevistos naturales de los últimos días (disparador: probabilidad por día con la semilla del mundo). Idempotente: un
   * día que ya se aplicó no se repite. Falla y tormenta caen en las naves de las empresas de jugador; la escasez, en un productor.
   */
  async imprevistosNaturales(mundoId: string, semilla: number, ahoraMs: number, naves: ReadonlyMap<string, boolean>, diasAtras = 3): Promise<readonly string[]> {
    const hechos: string[] = [];
    const unidades = await this.repo.unidades(mundoId);
    const series = await this.repo.series(mundoId);
    const productores = unidades.filter((u) => series.find((s) => s.id === u.serieId)?.capacidades.includes('produccion')).sort((x, y) => x.id.localeCompare(y.id));
    const idsDeNaves = [...naves.keys()].sort();
    for (let dia = diaDe(ahoraMs) - diasAtras; dia <= diaDe(ahoraMs); dia++) {
      for (const imp of imprevistosNaturalesDelDia(semilla, dia)) {
        const objetivo = imp.tipo === 'escasez-de-combustible' ? elegirEntre(productores.map((p) => p.id), imp.eleccion) : elegirEntre(idsDeNaves, imp.eleccion);
        if (!objetivo) continue;
        const aMs = (dia + 0.5) * 86_400_000;
        if (imp.tipo === 'tormenta-solar') {
          for (const id of idsDeNaves) {
            const nota = await this.imprevisto(mundoId, { id: `${imp.id}:${id}`, tipo: imp.tipo, unidadId: id, enMs: aMs, expuesta: naves.get(id) ?? false });
            if (nota) hechos.push(`${id}: ${nota}`);
          }
          continue;
        }
        const nota = await this.imprevisto(mundoId, { id: imp.id, tipo: imp.tipo, unidadId: objetivo, enMs: aMs });
        if (nota) hechos.push(`${objetivo}: ${nota}`);
      }
    }
    return hechos;
  }

  /** Un uso de la unidad (un vuelo): se rompe lo que le toque a sus defectos. Idempotente por `id`. */
  async usarUnidad(mundoId: string, unidadId: string, id: string, enMs: number, semilla: number): Promise<void> {
    await this.repo.transformar(mundoId, unidadId, id, (u) => conAverias(u, fallasDeUnUso(u, id, enMs, semilla), enMs));
  }

  /** Suma repuestos a bordo. Idempotente por `id`. */
  async cargarRepuestos(mundoId: string, unidadId: string, id: string, kg: number): Promise<void> {
    await this.repo.transformar(mundoId, unidadId, id, (u) => ({ ...u, repuestosKg: (u.repuestosKg ?? 0) + kg }));
  }

  /** Arregla una falla, gastando los repuestos de a bordo que se usen (0 si la repara el taller). Idempotente por `id`. */
  async reparar(mundoId: string, unidadId: string, id: string, averiaId: string, repuestosKg: number, enMs: number): Promise<void> {
    await this.repo.transformar(mundoId, unidadId, id, (u) => {
      const averia = (u.averias ?? []).find((a) => a.id === averiaId);
      if (!averia) return u;
      return {
        ...u,
        averias: (u.averias ?? []).filter((a) => a.id !== averiaId),
        repuestosKg: Math.max(0, (u.repuestosKg ?? 0) - repuestosKg),
        condicion: Math.min(1, Math.round((u.condicion + 0.1) * 100) / 100),
        historial: [...u.historial, { enMs, tipo: 'reparacion' as const, nota: `Reparada la falla de ${averia.componente} (${averia.id}).` }],
      };
    });
  }

  /** Pasa `kg` de un tanque a otro (vendedor → comprador): las dos puntas del combustible. Idempotente por `id`. */
  async trasvasar(mundoId: string, a: { readonly id: string; readonly desdeUnidadId: string; readonly haciaUnidadId: string; readonly kg: number }): Promise<ResultadoDeVentaDeCombustible> {
    const [desde, hacia] = await Promise.all([this.repo.unidad(mundoId, a.desdeUnidadId), this.repo.unidad(mundoId, a.haciaUnidadId)]);
    const sHacia = hacia ? await this.repo.serie(mundoId, hacia.serieId) : undefined;
    if (!desde || !hacia || !sHacia) return 'no-existe';
    const sale = await this.repo.moverCombustible(mundoId, a.desdeUnidadId, `${a.id}:d`, -a.kg, Number.MAX_SAFE_INTEGER);
    if (sale === 'sin-combustible' || sale === 'no-existe') return sale;
    const entra = await this.repo.moverCombustible(mundoId, a.haciaUnidadId, `${a.id}:c`, a.kg, sHacia.tanqueKg);
    if (entra === 'sin-lugar') {
      // No cabe: se le devuelve al que lo tenía, para no perder ni un kg.
      if (sale === 'aplicado') await this.repo.moverCombustible(mundoId, a.desdeUnidadId, `${a.id}:r`, a.kg, Number.MAX_SAFE_INTEGER);
      return 'sin-lugar';
    }
    return sale === 'ya-estaba' && entra === 'ya-estaba' ? 'ya-estaba' : 'aplicado';
  }

  /** Quema combustible de una nave (sale del mundo). Si queda menos de lo pedido, se gasta todo lo que queda. Idempotente por `id`. */
  quemar(mundoId: string, unidadId: string, id: string, kg: number): Promise<ResultadoDeCombustible> {
    return this.repo.moverCombustible(mundoId, unidadId, id, -kg, Number.MAX_SAFE_INTEGER, true);
  }
}

export type ResultadoDeVentaDeCombustible = 'aplicado' | 'ya-estaba' | 'no-existe' | 'sin-combustible' | 'sin-lugar';

export const aFisica = (s: Serie, u: Unidad): FisicaDeActivo => {
  const incidentes = u.historial.flatMap((h) => (h.id ? [{ id: h.id, enMs: h.enMs, texto: h.nota }] : [])).slice(-5);
  return {
    serie: s.nombre, capacidades: s.capacidades, masaSecaKg: s.masaSecaKg, empujeN: s.empujeN, tanqueKg: s.tanqueKg, ...serieConFallas(s, u), combustibleKg: u.combustibleKg, condicion: u.condicion,
    ...(u.repuestosKg ? { repuestosKg: u.repuestosKg } : {}),
    ...(u.averias?.length ? { averias: u.averias } : {}),
    ...(incidentes.length ? { incidentes } : {}),
  };
};

const hash = (t: string): number => [...t].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
