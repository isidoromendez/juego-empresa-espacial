import { describe, expect, it } from 'vitest';
import { puedeCrearEmpresa, situacionDeIA } from './ia.js';

const cfg = (estado: 'ok' | 'invalida' | 'sin-credito' | 'otro', mensaje?: string) => ({ proveedor: 'openai' as const, modelo: 'm', ultimos4: '1234', estado, actualizadoMs: 0, ...(mensaje ? { mensaje } : {}) });

describe('situación de la IA del jugador', () => {
  it('mientras no se sabe, carga', () => {
    expect(situacionDeIA(undefined, undefined).tipo).toBe('cargando');
    expect(situacionDeIA(null, undefined).tipo).toBe('cargando');
  });
  it('sin config: falta, salvo para un administrador (usa la de la casa)', () => {
    expect(situacionDeIA(null, false).tipo).toBe('falta');
    expect(situacionDeIA(null, true).tipo).toBe('casa');
  });
  it('key rechazada pausa; sin crédito y otros fallos solo avisan', () => {
    expect(situacionDeIA(cfg('invalida', 'mal'), false)).toEqual({ tipo: 'rechazada', mensaje: 'mal' });
    expect(situacionDeIA(cfg('sin-credito'), false).tipo).toBe('aviso');
    expect(situacionDeIA(cfg('otro'), false).tipo).toBe('aviso');
    expect(situacionDeIA(cfg('ok'), false).tipo).toBe('ok');
  });
  it('solo se crea la empresa si el mundo va a poder pensar', () => {
    expect(puedeCrearEmpresa(situacionDeIA(null, false))).toBe(false);
    expect(puedeCrearEmpresa(situacionDeIA(cfg('invalida'), false))).toBe(false);
    expect(puedeCrearEmpresa(situacionDeIA(null, true))).toBe(true);
    expect(puedeCrearEmpresa(situacionDeIA(cfg('ok'), false))).toBe(true);
  });
});
