import { isIP } from 'node:net';

/** Resuelve un nombre a sus direcciones (se inyecta para probar). */
export type Resolver = (host: string) => Promise<readonly string[]>;

/** Direcciones que un servidor nuestro no debe visitar por pedido de un jugador: la propia máquina, la red interna y los metadatos de la nube. */
export function esDireccionInterna(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === '::1' || v6 === '::' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80');
}

/** Valida la dirección base de un proveedor "compatible": https, sin usuario ni clave, sin nombres internos y sin resolver a direcciones internas. Devuelve la dirección sin barra final. */
export async function urlBaseSegura(texto: string, resolver: Resolver): Promise<string> {
  let u: URL;
  try {
    u = new URL(texto);
  } catch {
    throw new Error('La dirección no es válida.');
  }
  if (u.protocol !== 'https:') throw new Error('La dirección tiene que empezar con https://');
  if (u.username || u.password) throw new Error('La dirección no puede llevar usuario ni clave.');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local') || !host.includes('.') && isIP(host) === 0) throw new Error('Esa dirección es interna: no se puede usar.');
  const ips = isIP(host) !== 0 ? [host] : await resolver(host).catch(() => [] as readonly string[]);
  if (ips.length === 0) throw new Error('No se pudo resolver el nombre de esa dirección.');
  if (ips.some(esDireccionInterna)) throw new Error('Esa dirección es interna: no se puede usar.');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}
