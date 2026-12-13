/**
 * Prueba de integración contra el emulador de Firestore (`npm run test:reglas`).
 * Verifica que el repositorio real hace lo mismo que el de memoria.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';
import { ejecutarComando } from '../src/aplicacion/ejecutarComando.js';
import { huellaSha256 } from '../src/adaptadores/huella/sha256.js';
import { RepositorioFirestore } from '../src/adaptadores/firestore/repositorioFirestore.js';

const reloj = { ahora: () => new Date('2026-12-12T22:00:00.000Z') };
const pedido = (n: number) => ({
  idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(n)),
  versionApi: VERSION_API,
  cmd: { tipo: 'crearPartida', nombreEmpresa: 'Astilleros del Plata', rubro: 'turismo espacial' },
});

describe('RepositorioFirestore (emulador)', () => {
  beforeAll(() => {
    initializeApp({ projectId: 'light-delay-reglas' });
  });

  it('crearPartida escribe el mundo y repetirla no lo duplica', async () => {
    const db = getFirestore();
    const deps = { reloj, repositorio: new RepositorioFirestore(db), huella: huellaSha256 };
    const uid = `u-${Date.now()}`;
    const r = await ejecutarComando(uid, pedido(1), deps);
    expect(r).toEqual({ tipo: 'partida-creada', mundoId: mundoDe(uid) });

    const base = db.doc(`mundos/${mundoDe(uid)}`);
    expect((await base.get()).data()).toEqual({ miembros: [uid] });
    expect((await base.collection('nucleo').doc('actual').get()).exists).toBe(true);
    expect((await base.collection('empresas').doc('e-jugador').get()).data()).toMatchObject({ duenoUid: uid });
    expect((await base.collection('empresas').doc('e-jugador').collection('activos').doc('a-nave').get()).exists).toBe(true);

    const nucleoAntes = (await base.collection('nucleo').doc('actual').get()).data();
    await ejecutarComando(uid, pedido(1), deps);
    await ejecutarComando(uid, pedido(2), deps);
    expect((await base.collection('nucleo').doc('actual').get()).data()).toEqual(nucleoAntes);
  });
});
