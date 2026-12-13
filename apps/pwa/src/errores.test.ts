import { describe, expect, it } from 'vitest';
import { textoDeError } from './errores.js';

describe('textoDeError', () => {
  it('sin conexión, lo dice sea cual sea el error', () => {
    expect(textoDeError(new Error('x'), false, 'por defecto')).toMatch(/sin conexión/);
  });
  it('los errores de red y servidor caído se explican en castellano', () => {
    expect(textoDeError({ code: 'functions/unavailable', message: 'unavailable' }, true, 'd')).toMatch(/servidor/);
    expect(textoDeError({ code: 'functions/unauthenticated' }, true, 'd')).toMatch(/sesión/);
    expect(textoDeError({ code: 'functions/resource-exhausted' }, true, 'd')).toMatch(/Esperá/);
  });
  it('los mensajes que escribe el servidor para el jugador se conservan', () => {
    expect(textoDeError({ code: 'functions/failed-precondition', message: 'No alcanza la caja.' }, true, 'd')).toBe('No alcanza la caja.');
    expect(textoDeError({ code: 'functions/not-found', message: ' ' }, true, 'd')).toBe('d');
  });
  it('lo desconocido cae en el texto por defecto, sin mostrar detalles técnicos', () => {
    expect(textoDeError(new Error('TypeError: x is undefined'), true, 'No se pudo.')).toBe('No se pudo.');
    expect(textoDeError(undefined, true, 'No se pudo.')).toBe('No se pudo.');
  });
});
