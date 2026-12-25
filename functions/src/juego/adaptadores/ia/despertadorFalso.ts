import type { EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import type { Despertador } from '../../puertos/despertador.js';

/** Lo que el despertador falso puede contestar en una charla: un texto y, si quiere, un pedido de plata. */
export interface RespuestaFalsa {
  readonly texto: string;
  readonly gasto?: { readonly monto: number; readonly concepto: string };
  /** Pide que lo despierten en ese instante. */
  readonly pideDespertarEnMs?: number;
  /** Una función del catálogo que propone usar (aceptar un pedido, publicar un aviso…). */
  readonly accion?: { readonly funcion: string; readonly argumentos: Readonly<Record<string, unknown>> };
}

/** Proveedor de personas falso para pruebas del juego (sin red): contesta lo que indique `responder` y guarda lo que le llegó. */
export class DespertadorFalso implements Despertador {
  readonly entradas: EntradaDeDespertar[] = [];

  constructor(private readonly responder: (entrada: EntradaDeDespertar) => RespuestaFalsa | Promise<RespuestaFalsa>) {}

  /** Las novedades de cada llamada, juntas en un texto (para buscar qué se le contó a la persona). */
  get novedades(): string[] {
    return this.entradas.map((e) => e.novedades.map((n) => n.texto).join('\n'));
  }

  async despertar(entrada: EntradaDeDespertar): Promise<SalidaDeDespertar> {
    this.entradas.push(entrada);
    const r = await this.responder(entrada);
    return {
      idempotencia: entrada.idempotencia,
      ...(r.texto ? { mensaje: { para: entrada.duenoId, texto: r.texto } } : {}),
      ...(r.pideDespertarEnMs !== undefined ? { pideDespertarEnMs: r.pideDespertarEnMs } : {}),
      ...(r.gasto ? { accion: { funcion: 'gastar', argumentos: { monto: r.gasto.monto, concepto: r.gasto.concepto } } } : r.accion ? { accion: { funcion: r.accion.funcion, argumentos: { ...r.accion.argumentos } } } : {}),
    };
  }
}
