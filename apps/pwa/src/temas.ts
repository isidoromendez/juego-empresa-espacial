/** Temas de la consola: solo cambian los colores (docs/ui.md). Cada uno es minimalista: fondo, texto, un gris, una línea fina y un único acento.
 *  Los valores están en `estilos.css` (`[data-tema]`); acá van el orden, los nombres y el color de la barra del navegador. */
export const TEMAS = [
  { id: 'plano', nombre: 'Plano azul', modo: 'oscuro', fondo: '#0a2766', acento: '#ff8a3d', detalle: 'Azul de plano técnico con cuadrícula y naranja. El inicial.' },
  { id: 'consola', nombre: 'Consola ámbar', modo: 'oscuro', fondo: '#000000', acento: '#ffb000', detalle: 'Negro puro y ámbar. El de antes.' },
  { id: 'grafito', nombre: 'Grafito hielo', modo: 'oscuro', fondo: '#15171a', acento: '#7cc4ff', detalle: 'Gris carbón suave y celeste.' },
  { id: 'medianoche', nombre: 'Medianoche menta', modo: 'oscuro', fondo: '#0a1020', acento: '#5eead4', detalle: 'Azul noche y menta.' },
  { id: 'papel', nombre: 'Papel ámbar', modo: 'claro', fondo: '#f6f4ee', acento: '#a14a00', detalle: 'Blanco cálido y ámbar oscuro.' },
  { id: 'nieve', nombre: 'Nieve azul', modo: 'claro', fondo: '#f4f6f9', acento: '#1d4ed8', detalle: 'Blanco frío y azul.' },
  { id: 'blanco', nombre: 'Blanco verde azulado', modo: 'claro', fondo: '#ffffff', acento: '#0f766e', detalle: 'Blanco puro y verde azulado.' },
] as const;

export type TemaId = (typeof TEMAS)[number]['id'];

export const TEMA_INICIAL: TemaId = 'plano';

/** Clave con la que se recuerda el tema en este dispositivo. */
export const CLAVE_DE_TEMA = 'ld-tema';

export const esTema = (valor: unknown): valor is TemaId => TEMAS.some((t) => t.id === valor);

interface Almacen {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
}

/** El tema guardado en este dispositivo; si no hay o no se puede leer, el inicial. */
export function leerTema(almacen: Pick<Almacen, 'getItem'> | undefined): TemaId {
  try {
    const guardado = almacen?.getItem(CLAVE_DE_TEMA);
    return esTema(guardado) ? guardado : TEMA_INICIAL;
  } catch {
    return TEMA_INICIAL;
  }
}

/** Recuerda el tema. Si el navegador no deja guardar, el tema igual vale hasta cerrar la app. */
export function guardarTema(almacen: Pick<Almacen, 'setItem'> | undefined, id: TemaId): void {
  try {
    almacen?.setItem(CLAVE_DE_TEMA, id);
  } catch {
    // Sin almacenamiento (modo privado, por ejemplo): no es un error para el jugador.
  }
}

interface Atributos {
  setAttribute(nombre: string, valor: string): void;
}

/** Pone el tema en la página y tiñe la barra del navegador con el fondo. */
export function aplicarTema(id: TemaId, raiz: Atributos, barra?: Atributos | null): void {
  raiz.setAttribute('data-tema', id);
  const tema = TEMAS.find((t) => t.id === id) ?? TEMAS[0];
  barra?.setAttribute('content', tema.fondo);
}
