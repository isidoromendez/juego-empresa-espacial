const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // base 32 de Crockford

/** ULID de 26 caracteres: 48 bits de tiempo + 80 bits de azar. Puro: el reloj y el azar entran por parámetro. */
export function nuevaIdempotencia(ahoraMs: number, aleatorio: Uint8Array): string {
  if (!Number.isInteger(ahoraMs) || ahoraMs < 0 || ahoraMs >= 2 ** 48) throw new RangeError('Tiempo fuera de rango');
  if (aleatorio.length < 10) throw new RangeError('Se necesitan 10 bytes de azar');

  let tiempo = '';
  let t = ahoraMs;
  for (let i = 0; i < 10; i++) {
    tiempo = ALFABETO.charAt(t % 32) + tiempo;
    t = Math.floor(t / 32);
  }

  let r = 0n;
  for (let i = 0; i < 10; i++) r = (r << 8n) | BigInt(aleatorio[i] ?? 0);
  let azar = '';
  for (let i = 0; i < 16; i++) {
    azar = ALFABETO.charAt(Number(r & 31n)) + azar;
    r >>= 5n;
  }
  return tiempo + azar;
}
