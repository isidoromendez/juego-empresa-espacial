/**
 * Lectura periódica (paso 8; **propuesta**, docs/decisiones.md): cada tanto —no por evento— a un miembro se le
 * pide a la IA que "piense" lo que le pasó desde la última vez. Este módulo es la parte pura: dice a quién le toca
 * (`miembrosParaLeer`) y aplica lo que la IA propuso (`aplicarLectura`). La llamada a la IA está afuera (en las
 * funciones), fuera de toda transacción. La IA propone y el motor dispone: se valida todo.
 *
 * Qué puede proponer la IA en una lectura: una postura nueva o corregida (familia en datos, ver `posturas.ts`) o
 * un ajuste de la relación con el dueño (como en el chat: con tope por paso). Una lectura aplica a lo sumo un ajuste
 * de relación y unas pocas posturas. Si la IA no contesta, la marca no avanza y se reintenta en la próxima pasada.
 */
import { MAX_PROPUESTAS_POR_LECTURA, MAX_LECTURAS_POR_MUNDO_Y_PASADA } from '@light-delay/contrato';
export { MAX_PROPUESTAS_POR_LECTURA, MAX_LECTURAS_POR_MUNDO_Y_PASADA };
import { type CasoNoCubierto, casoValido } from '@light-delay/personas';
import { agregarDato, conMemoria, MemoriaInvalida, memoriaDe, estaVigente } from '@light-delay/personas';
import { cerrarLectura, conHistorial, hechosSinLeer, historialDe, lecturaDebida } from '@light-delay/personas';
import { gerenteDe } from './gerencia.js';
import type { Nucleo } from './nucleo.js';
import { MAX_POSTURAS_POR_MIEMBRO, datoDePostura } from '@light-delay/personas';
import { aplicarPropuestas, type Propuesta, type Rechazo } from './propuestas.js';

const MS_POR_DIA = 86_400_000;

export type PropuestaDeLectura =
  | { readonly tipo: 'postura'; readonly estructura: Readonly<Record<string, string | number | boolean>>; readonly texto: string; readonly vigenciaDias?: number | undefined }
  | { readonly tipo: 'ajustar-relacion'; readonly confianza?: number | undefined; readonly lealtad?: number | undefined; readonly roces?: number | undefined }
  /** Algo que ninguna familia cubre: se anota, abstracto y anónimo, para procesarlo fuera del juego. No cambia nada en el mundo. */
  | { readonly tipo: 'caso-no-cubierto'; readonly area?: string | undefined; readonly disparador?: string | undefined; readonly cambio?: string | undefined };

/** A quién le toca leer. Por ahora solo el gerente de operaciones de la empresa del jugador. */
export function miembrosParaLeer(nucleo: Nucleo, ahoraMs: number): readonly string[] {
  const ids: string[] = [];
  for (const e of Object.values(nucleo.mundo.empresas)) {
    if (e.duenoUid === null) continue;
    const g = gerenteDe(nucleo.mundo, e.id);
    if (g && lecturaDebida(historialDe(nucleo.mundo, g.id), ahoraMs)) ids.push(g.id);
  }
  return ids;
}

/** Hasta qué hora llegan los hechos que la lectura va a ver: se calcula ANTES de llamar a la IA y se usa al aplicar. */
export const hastaDeLectura = (nucleo: Nucleo, personaId: string): number => Math.max(...hechosSinLeer(historialDe(nucleo.mundo, personaId)).map((h) => h.enMs));

export interface ResultadoDeLectura {
  readonly nucleo: Nucleo;
  /** Los casos no cubiertos que dejó la lectura (a lo sumo uno), listos para la bandeja global. */
  readonly casos: readonly CasoNoCubierto[];
  readonly aplicadas: readonly PropuestaDeLectura[];
  readonly rechazadas: readonly { readonly propuesta: PropuestaDeLectura; readonly motivo: string }[];
}

export function aplicarLectura(nucleo: Nucleo, personaId: string, propuestas: readonly PropuestaDeLectura[], hastaMs: number, ahoraMs: number): ResultadoDeLectura {
  const aplicadas: PropuestaDeLectura[] = [];
  const rechazadas: { propuesta: PropuestaDeLectura; motivo: string }[] = [];
  let n = nucleo;
  const persona = n.mundo.personas[personaId];
  const empresa = persona?.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
  let ajustes = 0;
  const casos: CasoNoCubierto[] = [];

  for (const [i, p] of propuestas.entries()) {
    if (i >= MAX_PROPUESTAS_POR_LECTURA) {
      rechazadas.push({ propuesta: p, motivo: 'Una lectura aplica pocas propuestas.' });
      continue;
    }
    if (!persona || !empresa || empresa.duenoUid === null) {
      rechazadas.push({ propuesta: p, motivo: 'Solo se lee a los miembros del equipo del jugador.' });
      continue;
    }
    if (p.tipo === 'caso-no-cubierto') {
      const caso = casoValido(p);
      if (!caso) rechazadas.push({ propuesta: p, motivo: 'El caso tiene que armarse con piezas del catálogo.' });
      else if (casos.length >= 1) rechazadas.push({ propuesta: p, motivo: 'Una lectura deja un solo caso.' });
      else {
        casos.push(caso);
        aplicadas.push(p);
      }
      continue;
    }
    if (p.tipo === 'ajustar-relacion') {
      if (ajustes >= 1) {
        rechazadas.push({ propuesta: p, motivo: 'Una lectura ajusta la relación una sola vez.' });
        continue;
      }
      const r = aplicarPropuestas(n, personaId, [p as Propuesta], ahoraMs);
      n = r.nucleo;
      if (r.aplicadas.length) {
        ajustes++;
        aplicadas.push(p);
      } else rechazadas.push({ propuesta: p, motivo: r.rechazadas.map((x: Rechazo) => x.motivo).join(' ') });
      continue;
    }
    const dato = datoDePostura(p.estructura, p.texto, ahoraMs, (p.vigenciaDias ?? 30) * MS_POR_DIA);
    if (typeof dato === 'string') {
      rechazadas.push({ propuesta: p, motivo: dato });
      continue;
    }
    let memoria = memoriaDe(n.mundo, personaId);
    // Tope de posturas: las vencidas se descartan y, si sigue lleno, sale la más vieja (salvo que esta corrija una existente).
    const posturas = memoria.datos.filter((d) => d.clase === 'postura');
    const vivas = posturas.filter((d) => estaVigente(d, ahoraMs) || d.id === dato.id);
    memoria = { ...memoria, datos: memoria.datos.filter((d) => d.clase !== 'postura' || vivas.includes(d)) };
    const distintas = vivas.filter((d) => d.id !== dato.id);
    if (distintas.length >= MAX_POSTURAS_POR_MIEMBRO) {
      const [fuera] = [...distintas].sort((a, b) => a.desdeMs - b.desdeMs || a.id.localeCompare(b.id));
      memoria = { ...memoria, datos: memoria.datos.filter((d) => d !== fuera) };
    }
    try {
      n = { ...n, mundo: conMemoria(n.mundo, agregarDato(memoria, dato, ahoraMs)) };
      aplicadas.push(p);
    } catch (e) {
      if (!(e instanceof MemoriaInvalida)) throw e;
      rechazadas.push({ propuesta: p, motivo: e.message });
    }
  }
  // La lectura se hizo: la marca avanza aunque se haya rechazado todo (si la IA no contestó, esto no se llama).
  n = { ...n, mundo: conHistorial(n.mundo, cerrarLectura(historialDe(n.mundo, personaId), hastaMs, ahoraMs)) };
  return { nucleo: n, casos, aplicadas, rechazadas };
}
