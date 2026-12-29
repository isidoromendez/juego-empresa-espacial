import { randomBytes } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { ConfigDeIALeida, EstadoDeIA, ProveedorIA } from '@light-delay/modelo';
import type { IADelJugador, RepositorioDeIA } from '../../puertos/repositorioDeIA.js';
import { cifrar, claveDeCifrado, descifrar } from '../ia/cifrado.js';

const esUid = (uid: string): boolean => uid !== '' && !uid.includes('/');

/**
 * `usuarios/{uid}/ia/config`: lo que la PWA lee (proveedor, modelo, últimos 4 caracteres de la key, estado).
 * `iaSecretos/{uid}`: la key cifrada; las reglas lo niegan todo, solo lo toca el servidor.
 * `sistema/clavesIA`: la sal del cifrado (al azar, se crea sola la primera vez). El secreto de la función es el otro material.
 */
export class IAFirestore implements RepositorioDeIA {
  private sal: Promise<Buffer> | undefined;

  constructor(private readonly db: Firestore, private readonly secreto: () => string) {}

  private async clave(): Promise<Buffer> {
    this.sal ??= (async () => {
      const ref = this.db.doc('sistema/clavesIA');
      const ya = (await ref.get()).get('sal') as string | undefined;
      if (ya) return Buffer.from(ya, 'base64');
      const nueva = randomBytes(32);
      // `create` falla si otra instancia la creó primero: en ese caso se usa la que quedó.
      await ref.create({ sal: nueva.toString('base64') }).catch(() => undefined);
      return Buffer.from(((await ref.get()).get('sal') as string), 'base64');
    })();
    return claveDeCifrado(await this.sal, this.secreto());
  }

  async leer(uid: string): Promise<IADelJugador | null> {
    if (!esUid(uid)) return null;
    const doc = await this.db.doc(`usuarios/${uid}/ia/config`).get();
    if (!doc.exists) return null;
    const d = doc.data() as Record<string, unknown>;
    const config: ConfigDeIALeida = {
      proveedor: d.proveedor as ProveedorIA,
      modelo: String(d.modelo ?? ''),
      ...(typeof d.baseUrl === 'string' ? { baseUrl: d.baseUrl } : {}),
      ultimos4: String(d.ultimos4 ?? ''),
      estado: (d.estado as EstadoDeIA | undefined) ?? 'ok',
      ...(typeof d.mensaje === 'string' ? { mensaje: d.mensaje } : {}),
      actualizadoMs: Number(d.actualizadoMs ?? 0),
    };
    const cifrado = (await this.db.doc(`iaSecretos/${uid}`).get()).get('cifrado') as string | undefined;
    return { config, clave: cifrado ? descifrar(cifrado, await this.clave()) : null };
  }

  async guardar(uid: string, datos: { proveedor: ProveedorIA; modelo: string; baseUrl?: string; clave: string }, ahoraMs: number): Promise<void> {
    if (!esUid(uid)) throw new Error('uid inválido');
    await this.db.doc(`iaSecretos/${uid}`).set({ cifrado: cifrar(datos.clave, await this.clave()) });
    await this.db.doc(`usuarios/${uid}/ia/config`).set({
      proveedor: datos.proveedor,
      modelo: datos.modelo,
      ...(datos.baseUrl ? { baseUrl: datos.baseUrl } : {}),
      ultimos4: datos.clave.slice(-4),
      estado: 'ok',
      actualizadoMs: ahoraMs,
    });
  }

  async borrar(uid: string): Promise<void> {
    if (!esUid(uid)) return;
    await this.db.doc(`iaSecretos/${uid}`).delete();
    await this.db.doc(`usuarios/${uid}/ia/config`).delete();
  }

  async marcarEstado(uid: string, estado: EstadoDeIA, mensaje: string | undefined, ahoraMs: number): Promise<void> {
    if (!esUid(uid)) return;
    await this.db.doc(`usuarios/${uid}/ia/config`).update({ estado, mensaje: mensaje ?? null, actualizadoMs: ahoraMs });
  }
}
