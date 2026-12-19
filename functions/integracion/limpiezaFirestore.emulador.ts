/**
 * Prueba de integración de la limpieza diaria contra el emulador de Firestore (`npm run test:reglas`).
 * Es lo que borra datos de verdad, así que se prueba qué se borra y, sobre todo, qué NO se borra.
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';
import { LimpiezaFirestore } from '../src/juego/adaptadores/firestore/limpiezaFirestore.js';
import { limpiezaDiaria } from '../src/juego/aplicacion/limpieza.js';

const DIA = 86_400_000;
const AHORA = Date.parse('2027-03-01T12:00:00Z');

describe('LimpiezaFirestore (emulador)', () => {
  beforeAll(() => {
    initializeApp({ projectId: 'light-delay-reglas' });
  });

  it('borra lo viejo ya despachado, los anexos viejos y los comandos viejos, y deja todo lo demás', async () => {
    const db = getFirestore();
    const m = db.doc(`mundos/m-limpieza-${Date.now()}`);
    await m.set({ miembros: ['u'] });
    // bandeja de salida
    await m.collection('salida').doc('vieja-despachada').set({ creadoEn: AHORA - 31 * DIA, despachado: true });
    await m.collection('salida').doc('vieja-en-cola').set({ creadoEn: AHORA - 31 * DIA, despachado: false });
    await m.collection('salida').doc('reciente-despachada').set({ creadoEn: AHORA - 29 * DIA, despachado: true });
    // anexos
    await m.collection('anexos').doc('viejo').set({ enMs: AHORA - 91 * DIA });
    await m.collection('anexos').doc('reciente').set({ enMs: AHORA - 89 * DIA });
    await m.collection('anexos').doc('sin-fecha').set({ tipo: 'raro' });
    // comandos
    await m.collection('comandos').doc('viejo').set({ procesadoEn: AHORA - 31 * DIA, respuesta: '{}' });
    await m.collection('comandos').doc('reciente').set({ procesadoEn: AHORA - 29 * DIA, respuesta: '{}' });
    // lo que nunca se toca
    await m.collection('nucleo').doc('actual').set({ version: 1, datos: '{}' });
    await m.collection('empresas').doc('e-jugador').collection('canales').doc('c').collection('mensajes').doc('x').set({ txMs: AHORA - 200 * DIA });
    await m.collection('empresas').doc('e-jugador').collection('partes').doc('p').set({ enMs: AHORA - 200 * DIA });

    const r = await limpiezaDiaria(new LimpiezaFirestore(db), AHORA);
    expect(r.salida).toBeGreaterThanOrEqual(1);
    expect(r.anexos).toBeGreaterThanOrEqual(1);
    expect(r.comandos).toBeGreaterThanOrEqual(1);

    const existe = async (ruta: string) => (await db.doc(`${m.path}/${ruta}`).get()).exists;
    expect(await existe('salida/vieja-despachada')).toBe(false);
    expect(await existe('salida/vieja-en-cola')).toBe(true);
    expect(await existe('salida/reciente-despachada')).toBe(true);
    expect(await existe('anexos/viejo')).toBe(false);
    expect(await existe('anexos/reciente')).toBe(true);
    expect(await existe('anexos/sin-fecha')).toBe(true);
    expect(await existe('comandos/viejo')).toBe(false);
    expect(await existe('comandos/reciente')).toBe(true);
    expect(await existe('nucleo/actual')).toBe(true);
    expect(await existe('empresas/e-jugador/canales/c/mensajes/x')).toBe(true);
    expect(await existe('empresas/e-jugador/partes/p')).toBe(true);
  });
});
