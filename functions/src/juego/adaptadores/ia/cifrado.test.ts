import { describe, expect, it } from 'vitest';
import { cifrar, claveDeCifrado, descifrar } from './cifrado.js';

describe('cifrado de las keys', () => {
  const sal = Buffer.alloc(32, 7);
  it('lo que se cifra se recupera, y el texto cifrado no deja ver la key', () => {
    const c = claveDeCifrado(sal, 'secreto-de-la-funcion');
    const x = cifrar('sk-ant-clave-larga-1234', c);
    expect(x).not.toContain('sk-ant');
    expect(descifrar(x, c)).toBe('sk-ant-clave-larga-1234');
  });
  it('cada cifrado es distinto (iv al azar)', () => {
    const c = claveDeCifrado(sal, 's');
    expect(cifrar('igual', c)).not.toBe(cifrar('igual', c));
  });
  it('con otro secreto, otra sal o el dato tocado no se abre', () => {
    const x = cifrar('clave', claveDeCifrado(sal, 'uno'));
    expect(descifrar(x, claveDeCifrado(sal, 'otro'))).toBeNull();
    expect(descifrar(x, claveDeCifrado(Buffer.alloc(32, 8), 'uno'))).toBeNull();
    const roto = Buffer.from(x, 'base64');
    roto[roto.length - 1] ^= 1;
    expect(descifrar(roto.toString('base64'), claveDeCifrado(sal, 'uno'))).toBeNull();
    expect(descifrar('basura', claveDeCifrado(sal, 'uno'))).toBeNull();
  });
});
