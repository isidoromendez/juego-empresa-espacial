import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Cifrado de las API keys de los jugadores: AES-256-GCM. La clave de cifrado sale de dos materiales que viven en lugares
 * distintos (una sal al azar guardada solo para el servidor y un secreto de la función), así que ni la base sola ni el secreto solo alcanzan.
 */
export const claveDeCifrado = (sal: Buffer, secreto: string): Buffer => Buffer.from(hkdfSync('sha256', secreto, sal, 'light-delay/claves-ia/v1', 32));

export function cifrar(texto: string, clave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave, iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64');
}

/** Devuelve `null` si no se puede abrir (cambió el secreto, o el dato está dañado). */
export function descifrar(cifrado: string, clave: Buffer): string | null {
  try {
    const b = Buffer.from(cifrado, 'base64');
    const d = createDecipheriv('aes-256-gcm', clave, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
