/**
 * Proyecciones: el núcleo traducido a los documentos de lectura que ve la PWA
 * (`proyectar`, función pura). Solo sale lo que el jugador puede saber: nunca
 * rasgos, defectos ni números de la relación (decidido el 03/12: el estado de
 * la gente no se muestra con números; la relación sale en palabras).
 */
import { idDeCanal, idDeCanalDeEmpresa, idDeCanalDeNave } from './comunicaciones.js';
import { gastoMensual } from './economia.js';
import type { Ubicacion } from './espacio.js';
import type { Nucleo } from './nucleo.js';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };

export interface Proyeccion {
  /** Ruta del documento dentro del mundo, por ejemplo `empresas/e1/privado/finanzas`. */
  readonly ruta: string;
  readonly datos: { readonly [k: string]: Json };
}

/** Dónde está algo, en términos que ve el jugador (sin coordenadas). */
function lugar(u: Ubicacion): string {
  switch (u.tipo) {
    case 'tierra':
      return 'tierra';
    case 'orbita-terrestre':
      return 'orbita-terrestre';
    case 'luna':
      return 'luna';
    case 'orbita-lunar':
      return 'orbita-lunar';
    case 'transito':
      return 'transito';
  }
}

export function proyectar(nucleo: Nucleo): readonly Proyeccion[] {
  const { empresas, personas, activos } = nucleo.mundo;
  const salida: Proyeccion[] = [];

  for (const e of Object.values(empresas)) {
    salida.push({ ruta: `empresas/${e.id}`, datos: { nombre: e.nombre, rubro: e.rubro, duenoUid: e.duenoUid } });
    salida.push({
      ruta: `empresas/${e.id}/privado/finanzas`,
      datos: {
        caja: e.finanzas.caja,
        gastoMensual: gastoMensual(e.finanzas),
        diaPagoSueldos: e.finanzas.diaPagoSueldos,
        participacionDueno: e.finanzas.participacionDueno,
      },
    });
  }

  for (const d of Object.values(nucleo.mundo.decisiones ?? {})) {
    salida.push({
      ruta: `empresas/${d.empresaId}/decisiones/${d.id}`,
      datos: {
        titulo: d.titulo,
        texto: d.texto,
        opciones: d.opciones.map((o) => ({ id: o.id, texto: o.texto, costo: o.costo, riesgo: o.riesgo })),
        porDefecto: d.porDefecto,
        venceMs: d.venceMs,
        estado: d.estado,
        elegida: d.elegida ?? null,
        porOmision: d.porOmision ?? false,
        salioMal: d.salioMal ?? false,
      },
    });
  }

  for (const t of Object.values(nucleo.mundo.pedidos ?? {})) {
    salida.push({
      ruta: `empresas/${t.empresaId}/trabajos/${t.id}`,
      datos: {
        cliente: t.cliente,
        carga: t.carga,
        kg: t.kg,
        origen: t.origen ?? 'tierra',
        destino: t.destino,
        pago: t.pago,
        venceMs: t.venceMs,
        estado: t.estado,
        activoId: t.activoId ?? null,
        pilotoId: t.pilotoId ?? null,
        llegadaMs: t.llegadaMs ?? null,
      },
    });
  }

  for (const a of Object.values(nucleo.mundo.avisos ?? {})) {
    salida.push({
      ruta: `empresas/${a.empresaId}/avisos/${a.id}`,
      datos: { puesto: a.puesto, estado: a.estado, esperados: a.esperados, recibidos: a.recibidos, publicadoEn: a.publicadoEn },
    });
  }

  for (const p of Object.values(personas)) {
    if (p.candidatura && p.candidatura.sueldoPedido !== undefined) {
      salida.push({
        ruta: `empresas/${p.candidatura.empresaId}/candidaturas/${p.id}`,
        datos: { nombre: p.nombre, puesto: p.puesto, sueldoPedido: p.candidatura.sueldoPedido, avisoId: p.candidatura.avisoId, informe: p.candidatura.informe ?? null, lugar: lugar(p.ubicacion) },
      });
    }
    salida.push({
      ruta: `personas/${p.id}`,
      datos: { nombre: p.nombre, puesto: p.puesto, empresaId: p.empresaId, lugar: lugar(p.ubicacion) },
    });
    if (p.empresaId !== null) {
      const empresa = empresas[p.empresaId];
      const sueldo = empresa?.finanzas.sueldos.find((s) => s.id === p.id)?.mensual ?? 0;
      salida.push({
        ruta: `empresas/${p.empresaId}/legajos/${p.id}`,
        datos: { nombre: p.nombre, puesto: p.puesto, sueldo, trato: [...(p.trato ?? [])], ...(nucleo.mundo.primerMiembroId === p.id ? { primero: true } : {}) },
      });
    }
  }

  // Canales: el de la empresa y uno por persona con la que el dueño puede hablar (su equipo y los contactos sin dueño).
  for (const d of Object.values(empresas)) {
    if (d.duenoUid === null) continue;
    salida.push({ ruta: `empresas/${d.id}/canales/${idDeCanalDeEmpresa(d.id)}`, datos: { titulo: d.nombre, subtitulo: 'Todo el equipo', tipo: 'empresa', empresaId: d.id, miembros: Object.values(personas).filter((q) => q.empresaId === d.id && !q.candidatura).map((q) => ({ nombre: q.nombre, puesto: q.puesto ?? '' })) } });
    for (const p of Object.values(personas)) {
      const empresaDeP = p.empresaId === null ? undefined : empresas[p.empresaId];
      if (p.empresaId !== d.id && empresaDeP?.duenoUid !== null) continue;
      salida.push({
        ruta: `empresas/${d.id}/canales/${idDeCanal(p.id)}`,
        datos: {
          titulo: p.nombre,
          subtitulo: empresaDeP && p.empresaId !== d.id ? `${p.puesto} · ${empresaDeP.nombre}` : p.puesto,
          tipo: 'persona',
          personaId: p.id,
          lugar: lugar(p.ubicacion),
          miembros: [{ nombre: p.nombre, puesto: p.puesto ?? '' }],
        },
      });
    }
    // Canales de cada nave de la empresa: puente, telemetría y alertas.
    for (const a of Object.values(activos)) {
      if (a.empresaId !== d.id) continue;
      for (const [tipo, titulo] of [['puente', 'Puente'], ['telemetria', 'Telemetría'], ['alertas', 'Alertas']] as const) {
        salida.push({
          ruta: `empresas/${d.id}/canales/${idDeCanalDeNave(a.id, tipo)}`,
          datos: { titulo: `${titulo} ${a.matricula}`, subtitulo: a.modelo, tipo, activoId: a.id, lugar: lugar(a.ubicacion) },
        });
      }
    }
  }

  for (const a of Object.values(activos)) {
    salida.push({
      ruta: `empresas/${a.empresaId}/activos/${a.id}`,
      datos: {
        matricula: a.matricula,
        modelo: a.modelo,
        estado: a.estado,
        lugar: lugar(a.ubicacion),
        trayectoria: a.trayectoria
          ? {
              salidaMs: a.trayectoria.salidaMs,
              llegadaMs: a.trayectoria.llegadaMs,
              puntos: a.trayectoria.puntos.map((p) => ({ tMs: p.tMs, posicionKm: [...p.posicionKm] })),
            }
          : null,
      },
    });
  }

  return salida.sort((x, y) => (x.ruta < y.ruta ? -1 : x.ruta > y.ruta ? 1 : 0));
}
