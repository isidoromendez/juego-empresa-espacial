/**
 * La reflexión periódica de una persona (antes "lectura"; etapa 4f): cada tanto —no por evento— la persona repasa en
 * silencio lo que le pasó y puede sacar una conclusión (una postura), ajustar un poco cómo se siente con el dueño o
 * dejar un aviso anónimo de algo que ninguna familia cubre. Todo puro: este módulo arma lo que se le muestra y aplica lo
 * que la persona propuso, validándolo. La llamada al modelo es del proveedor. La IA propone y el código dispone.
 */
import { MAX_PROPUESTAS_POR_LECTURA } from '@light-delay/contrato';
import { type CasoNoCubierto, AREAS_DE_CASO, CAMBIOS_DE_CASO, DISPARADORES_DE_CASO, casoValido } from './casos.js';
import { type FichaDelProveedor, relacionCon } from './ficha.js';
import { cerrarLectura, hechosSinLeer, lecturaDebida } from './historial.js';
import { MemoriaInvalida, agregarDato, estaVigente, porPrecedencia, vigentes, type MemoriaDeMiembro } from './memoria.js';
import { describirRasgos } from './personalidad.js';
import { describirRelacion, ajustarRelacion, type Relacion } from './personas.js';
import { FAMILIAS, MAX_POSTURAS_POR_MIEMBRO, datoDePostura } from './posturas.js';

const MS_POR_DIA = 86_400_000;

export type PropuestaDeReflexion =
  | { readonly tipo: 'postura'; readonly estructura: Readonly<Record<string, string | number | boolean>>; readonly texto: string; readonly vigenciaDias?: number | undefined }
  | { readonly tipo: 'ajustar-relacion'; readonly confianza?: number | undefined; readonly lealtad?: number | undefined; readonly roces?: number | undefined }
  /** Algo que ninguna familia cubre: se anota, abstracto y anónimo, para procesarlo fuera del juego. No cambia nada. */
  | { readonly tipo: 'caso-no-cubierto'; readonly area?: string | undefined; readonly disparador?: string | undefined; readonly cambio?: string | undefined };

/** ¿Le toca reflexionar? Mira solo su historial y la hora. */
export const reflexionDebida = (f: FichaDelProveedor, ahoraMs: number): boolean => f.estado === 'activa' && lecturaDebida(f.historial, ahoraMs);

/** Hasta qué hora llegan los hechos que la reflexión va a ver: se calcula antes de llamar al modelo y se usa al aplicar. */
export const hastaDeReflexion = (f: FichaDelProveedor): number => Math.max(...hechosSinLeer(f.historial).map((h) => h.enMs));

/** El catálogo de familias, armado desde los datos: una familia nueva aparece sola, sin tocar el prompt. */
export function catalogoDeFamilias(): string {
  return Object.entries(FAMILIAS)
    .map(([nombre, fam]) => {
      const cond = Object.entries(fam.condiciones).map(([k, c]) => `${k} (${c.operador === 'igual' ? 'texto' : c.operador === 'desde' ? 'número, mínimo' : 'número, máximo'})`);
      const acc = Object.entries(fam.acciones).map(([k, a]) => `${k} (${a.tipo === 'opcion' ? a.opciones.join(' | ') : `número de ${a.min} a ${a.max}`})`);
      return `- familia "${nombre}". Condiciones: ${cond.join(', ')}. Acciones: ${acc.join(', ')}.`;
    })
    .join('\n');
}

/** Un ejemplo de `estructura` armado con la primera familia del catálogo: claves planas con punto, nunca objetos anidados. */
export function ejemploDeEstructura(): string {
  const [nombre, fam] = Object.entries(FAMILIAS)[0]!;
  const cond = Object.keys(fam.condiciones)[0];
  const acc = Object.entries(fam.acciones)[0];
  const ejemplo: Record<string, string | number> = { familia: nombre };
  if (cond) ejemplo[cond] = '<valor>';
  if (acc) ejemplo[acc[0]] = acc[1].tipo === 'opcion' ? acc[1].opciones[0]! : acc[1].min;
  return JSON.stringify(ejemplo);
}

/** Cómo tiene que contestar el modelo al reflexionar. */
export const FORMATO_DE_REFLEXION =
  'Contestá SOLO con un objeto JSON válido: {"propuestas": [ {"tipo":"postura","estructura":{"familia":"pedidos", ...},"texto":string,"vigenciaDias":number} | {"tipo":"ajustar-relacion","confianza"?:number,"lealtad"?:number,"roces"?:number} | {"tipo":"caso-no-cubierto","area":string,"disparador":string,"cambio":string} ]}. Si no hay nada que concluir, {"propuestas": []}.';

const SISTEMA = [
  'Sos una persona de un juego de gestión de una empresa espacial, ambientado en el futuro. Repasás en silencio lo que te pasó en el trabajo desde la última vez que lo pensaste.',
  'Podés sacar una conclusión sobre cómo trabajar de ahora en más (una "postura") y, si lo que pasó cambia cómo te sentís con tu jefe, proponer un ajuste chico de la relación. Proponer es opcional: si no hay nada claro, no propongas nada.',
  'Una postura es "con tal cliente o ruta o monto, hago tal cosa". Tiene que estar respaldada por lo que figura en LO QUE PASÓ y en tus contadores; no inventes clientes ni cifras. La suerte no es un error tuyo: ante un solo hecho dudoso no cambies de postura.',
  'Las posturas solo pueden usar estas familias, condiciones y acciones, y nada más:',
  '{{CATALOGO}}',
  'La "estructura" de una postura es un objeto PLANO: cada condición y cada acción es una clave con su nombre completo (con el punto) y un valor de texto o número; nunca objetos anidados. Ejemplo con el formato exacto: {{EJEMPLO}}',
  'Lo que el jefe te pidió expresamente manda sobre tus conclusiones: no lo contradigas. Tu forma de ser marca qué tan rápido concluís (alguien cauteloso concluye antes que consultar; alguien ambicioso, antes que aceptar solo).',
  `Si ninguna familia cubre lo que querés concluir, no inventes una postura: podés dejar un "caso-no-cubierto" (uno solo), que es un aviso anónimo y abstracto para los diseñadores del juego. Se arma ÚNICAMENTE con estas piezas, sin texto libre, sin nombres ni cifras: area (${AREAS_DE_CASO.join(' | ')}), disparador (${DISPARADORES_DE_CASO.join(' | ')}), cambio (${CAMBIOS_DE_CASO.join(' | ')}).`,
  FORMATO_DE_REFLEXION,
].join('\n');

/** Las instrucciones de la reflexión, con el catálogo vigente. */
export const sistemaDeReflexion = (): string => SISTEMA.replace('{{CATALOGO}}', catalogoDeFamilias()).replace('{{EJEMPLO}}', ejemploDeEstructura());

const FRASE_DE_CLASE: Readonly<Record<string, string>> = { acierto: 'salió bien', error: 'salió mal', dudoso: 'dudoso (pudo ser suerte)' };
/** Hasta cuántas cosas que le pidió el dueño se le muestran (lo que más pesa, primero). */
const MAXIMO_DE_PEDIDOS_A_MOSTRAR = 8;

/** Lo que el dueño le fue pidiendo, en texto (nunca la estructura). Sin pedidos no agrega nada. */
export function loQueLePidioElDueno(memoria: MemoriaDeMiembro, ahoraMs: number): readonly string[] {
  const datos = porPrecedencia(vigentes(memoria, ahoraMs)).slice(0, MAXIMO_DE_PEDIDOS_A_MOSTRAR);
  return datos.length ? ['LO QUE TE PIDIÓ EL JEFE:', ...datos.map((d) => `- ${d.texto}`)] : [];
}

/** Lo que se le muestra: quién es, su trato con el dueño, sus contadores, lo nuevo, lo que ya concluyó y lo que le pidieron. Sin números de la relación ni rasgos crudos. */
export function usuarioDeReflexion(f: FichaDelProveedor, duenoId: string, ahoraMs: number): string {
  const h = f.historial;
  const cuenta = (tabla: Readonly<Record<string, number>>, tope: number): string[] =>
    Object.entries(tabla)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, tope)
      .map(([k, n]) => `- ${k.split('|').join(' / ')}: ${n}`);
  const posturas = vigentes(f.memoria, ahoraMs, 'postura').map((d) => `- ${d.texto} (${JSON.stringify(d.estructura)})`);
  const trato = f.relaciones[duenoId] ? describirRelacion(relacionCon(f, duenoId)).join(', ') : 'recién se conocen';
  return [
    `PERSONA: ${f.nombre}. ${describirRasgos(f.rasgos).join('; ')}.${f.descripcion ? ` ${f.descripcion}` : ''}`,
    `TRATO CON EL JEFE: ${trato}.`,
    'TUS CONTADORES DE SIEMPRE (clase / área [/ sujeto]: cuántos):',
    ...cuenta(h.totales, 12),
    ...cuenta(h.porSujeto, 12),
    'LO QUE PASÓ DESDE LA ÚLTIMA VEZ:',
    ...hechosSinLeer(h).map((x) => `- ${FRASE_DE_CLASE[x.clase] ?? x.clase}: ${x.area}${x.sujeto ? ` con ${x.sujeto}` : ''}`),
    ...(posturas.length ? ['POSTURAS QUE YA TENÉS:', ...posturas] : []),
    ...loQueLePidioElDueno(f.memoria, ahoraMs),
  ].join('\n');
}

export interface ResultadoDeReflexion {
  readonly ficha: FichaDelProveedor;
  /** El caso no cubierto que dejó la reflexión (a lo sumo uno), listo para la bandeja global. */
  readonly casos: readonly CasoNoCubierto[];
  readonly aplicadas: readonly PropuestaDeReflexion[];
  readonly rechazadas: readonly { readonly propuesta: PropuestaDeReflexion; readonly motivo: string }[];
}

/** Aplica lo que la persona propuso. La marca de lectura avanza aunque se haya rechazado todo (si el modelo no contestó, esto no se llama). */
export function aplicarReflexion(ficha: FichaDelProveedor, duenoId: string, propuestas: readonly PropuestaDeReflexion[], hastaMs: number, ahoraMs: number): ResultadoDeReflexion {
  const aplicadas: PropuestaDeReflexion[] = [];
  const rechazadas: { propuesta: PropuestaDeReflexion; motivo: string }[] = [];
  const casos: CasoNoCubierto[] = [];
  let f = ficha;
  let ajustes = 0;

  for (const [i, p] of propuestas.entries()) {
    if (i >= MAX_PROPUESTAS_POR_LECTURA) {
      rechazadas.push({ propuesta: p, motivo: 'Una reflexión aplica pocas propuestas.' });
      continue;
    }
    if (p.tipo === 'caso-no-cubierto') {
      const caso = casoValido(p);
      if (!caso) rechazadas.push({ propuesta: p, motivo: 'El caso tiene que armarse con piezas del catálogo.' });
      else if (casos.length >= 1) rechazadas.push({ propuesta: p, motivo: 'Una reflexión deja un solo caso.' });
      else {
        casos.push(caso);
        aplicadas.push(p);
      }
      continue;
    }
    if (p.tipo === 'ajustar-relacion') {
      if (ajustes >= 1) {
        rechazadas.push({ propuesta: p, motivo: 'Una reflexión ajusta la relación una sola vez.' });
        continue;
      }
      const ajuste: Partial<Relacion> = {
        ...(p.confianza !== undefined ? { confianza: p.confianza } : {}),
        ...(p.lealtad !== undefined ? { lealtad: p.lealtad } : {}),
        ...(p.roces !== undefined ? { roces: p.roces } : {}),
      };
      f = { ...f, relaciones: { ...f.relaciones, [duenoId]: ajustarRelacion(relacionCon(f, duenoId), ajuste) } };
      ajustes++;
      aplicadas.push(p);
      continue;
    }
    const dato = datoDePostura(p.estructura, p.texto, ahoraMs, (p.vigenciaDias ?? 30) * MS_POR_DIA);
    if (typeof dato === 'string') {
      rechazadas.push({ propuesta: p, motivo: dato });
      continue;
    }
    let memoria = f.memoria;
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
      f = { ...f, memoria: agregarDato(memoria, dato, ahoraMs) };
      aplicadas.push(p);
    } catch (e) {
      if (!(e instanceof MemoriaInvalida)) throw e;
      rechazadas.push({ propuesta: p, motivo: e.message });
    }
  }
  return { ficha: { ...f, historial: cerrarLectura(f.historial, hastaMs, ahoraMs) }, casos, aplicadas, rechazadas };
}
