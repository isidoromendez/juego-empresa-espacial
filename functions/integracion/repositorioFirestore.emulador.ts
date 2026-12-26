/**
 * Prueba de integración contra el emulador de Firestore (`npm run test:reglas`).
 * Verifica que el repositorio real hace lo mismo que el de memoria.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';
import { ejecutarComando } from '../src/juego/aplicacion/ejecutarComando.js';
import { huellaSha256 } from '../src/juego/adaptadores/huella/sha256.js';
import { RepositorioFirestore } from '../src/juego/adaptadores/firestore/repositorioFirestore.js';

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
    expect((await base.get()).data()).toMatchObject({ miembros: [uid], ultimaAperturaMs: expect.any(Number), proximoEventoMs: expect.any(Number) });
    expect((await base.collection('nucleo').doc('actual').get()).exists).toBe(true);
    expect((await base.collection('empresas').doc('e-jugador').get()).data()).toMatchObject({ duenoUid: uid });
    // La partida de producto no trae nave: la empresa la consigue después con un acuerdo (docs/arquitectura-activos.md).
    expect((await base.collection('empresas').doc('e-jugador').collection('activos').doc('a-nave').get()).exists).toBe(false);

    const nucleoAntes = (await base.collection('nucleo').doc('actual').get()).data();
    await ejecutarComando(uid, pedido(1), deps);
    await ejecutarComando(uid, pedido(2), deps);
    expect((await base.collection('nucleo').doc('actual').get()).data()).toEqual(nucleoAntes);
  });

  it('abrir la sesión mucho después aplica los pagos y deja el mundo listo para el segundo plano', async () => {
    const db = getFirestore();
    const repositorio = new RepositorioFirestore(db);
    const uid = `v-${Date.now()}`;
    const creada = Date.parse('2026-12-12T22:00:00.000Z');
    const en = (ms: number) => ({ ahora: () => new Date(ms) });
    await ejecutarComando(uid, pedido(3), { reloj: en(creada), repositorio, huella: huellaSha256 });

    const vencidos = await repositorio.mundosConEventosVencidos(creada + 60 * 24 * 3600 * 1000);
    expect(vencidos.map((m) => m.mundoId)).toContain(mundoDe(uid));

    const abrir = { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(9)), versionApi: VERSION_API, cmd: { tipo: 'abrirSesion' } };
    const r = await ejecutarComando(uid, abrir, { reloj: en(creada + 60 * 24 * 3600 * 1000), repositorio, huella: huellaSha256 });
    expect(r).toMatchObject({ tipo: 'sesion-abierta', resumido: true });
    const base = db.doc(`mundos/${mundoDe(uid)}`);
    const caja = (await base.collection('empresas').doc('e-jugador').collection('privado').doc('finanzas').get()).get('caja') as number;
    expect(caja).toBeLessThanOrEqual(700_000);
    expect((await base.get()).get('ultimaAperturaMs')).toBe(creada + 60 * 24 * 3600 * 1000);
    expect((await base.collection('anexos').get()).size).toBeGreaterThan(0);
  });
});
