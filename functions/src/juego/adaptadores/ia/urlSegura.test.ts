import { describe, expect, it } from 'vitest';
import { esDireccionInterna, urlBaseSegura } from './urlSegura.js';

const publica = async () => ['104.18.2.3'];

describe('dirección base de un proveedor compatible', () => {
  it('acepta https público y saca la barra final', async () => {
    expect(await urlBaseSegura('https://openrouter.ai/api/v1/', publica)).toBe('https://openrouter.ai/api/v1');
  });
  it.each(['http://openrouter.ai/v1', 'https://usuario:clave@openrouter.ai/v1', 'https://localhost/v1', 'https://metadata.google.internal/x', 'https://intranet/v1', 'https://127.0.0.1/v1', 'https://169.254.169.254/latest', 'https://[::1]/v1', 'no es una url'])('rechaza %s', async (u) => {
    await expect(urlBaseSegura(u, publica)).rejects.toThrow();
  });
  it('rechaza un nombre público que resuelve a una dirección interna, o que no resuelve', async () => {
    await expect(urlBaseSegura('https://tramposo.ejemplo.com/v1', async () => ['10.0.0.5'])).rejects.toThrow('interna');
    await expect(urlBaseSegura('https://tramposo.ejemplo.com/v1', async () => { throw new Error('nxdomain'); })).rejects.toThrow('resolver');
  });
  it('reconoce las direcciones internas', () => {
    for (const ip of ['10.1.1.1', '172.16.0.1', '192.168.1.1', '127.0.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1']) expect(esDireccionInterna(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '104.18.2.3']) expect(esDireccionInterna(ip)).toBe(false);
  });
});
