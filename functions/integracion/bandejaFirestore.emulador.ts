/**
 * Prueba de integración de la cola de avisos contra el emulador de Firestore (`npm run test:reglas`):
 * la consulta `despachado == false`, el reclamo transaccional y la marca `avisosEnCola` que mira el barrido.
 */
import { mundoDe } from '@light-delay/modelo';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';
import { BandejaFirestore, VIGENCIA_DE_UN_RECLAMO_MS } from '../src/juego/adaptadores/firestore/bandejaFirestore.js';
import { RegistroFirestore } from '../src/juego/adaptadores/firestore/registroFirestore.js';
import { despacharCola } from '../src/juego/aplicacion/avisos.js';

const T = Date.parse('2026-12-16T18:00:00Z'); // 15:00 en Buenos Aires
const item = (tipo: string, avisarDesdeMs: number, datos: Record<string, unknown> | null = null) => ({ tipo, enMs: T, datos, estado: 'pendiente', intentos: 0, creadoEn: T, despachado: false, avisarDesdeMs });

describe('BandejaFirestore (emulador)', () => {
  beforeAll(() => {
    initializeApp({ projectId: 'light-delay-reglas' });
  });

  it('reclama solo lo que ya vale, una sola vez, y reintenta lo abandonado', async () => {
    const db = getFirestore();
    const uid = `b-${Date.now()}`;
    const mundoId = mundoDe(uid);
    const sal = db.collection(`mundos/${mundoId}/salida`);
    await db.doc(`mundos/${mundoId}`).set({ miembros: [uid], avisosEnCola: true, ultimaAperturaMs: 0 });
    await sal.doc('a').set(item('consulta-de-miembro', T, { nombre: 'Lucía', motivo: 'nave' }));
    await sal.doc('b').set(item('mensaje-de-persona', T + 3_600_000, { nombre: 'Marina', texto: 'Llegamos' })); // todavía viaja
    await sal.doc('c').set({ ...item('movimientos', T), despachado: true }); // ya cerrado

    const bandeja = new BandejaFirestore(db);
    const primero = await bandeja.reclamar(mundoId, T);
    expect(primero.map((x) => x.id)).toEqual(['a']);
    expect(await bandeja.reclamar(mundoId, T)).toEqual([]); // ya tomado
    expect((await bandeja.reclamar(mundoId, T + VIGENCIA_DE_UN_RECLAMO_MS + 1)).map((x) => x.id)).toEqual(['a']); // abandonado: se reintenta

    await bandeja.liberar(mundoId, ['a']);
    expect((await sal.doc('a').get()).get('estado')).toBe('pendiente');
    expect((await bandeja.reclamar(mundoId, T)).map((x) => x.id)).toEqual(['a']);
    await bandeja.cerrar(mundoId, ['a'], 'enviado', { aceptados: 1 });
    expect((await sal.doc('a').get()).data()).toMatchObject({ despachado: true, resultado: 'enviado', aceptados: 1 });

    await bandeja.cerrarColaSiVacia(mundoId); // todavía queda el mensaje que viaja
    expect((await db.doc(`mundos/${mundoId}`).get()).get('avisosEnCola')).toBe(true);
    expect(await bandeja.mundosConAvisosEnCola()).toContain(mundoId);
    await bandeja.cerrar(mundoId, ['b'], 'visto');
    await bandeja.cerrarColaSiVacia(mundoId);
    expect((await db.doc(`mundos/${mundoId}`).get()).get('avisosEnCola')).toBe(false);
    expect(await bandeja.mundosConAvisosEnCola()).not.toContain(mundoId);
  });

  it('el tope y el intervalo del registro se cumplen contra Firestore', async () => {
    const db = getFirestore();
    const registro = new RegistroFirestore(db);
    const uid = `r-${Date.now()}`;
    expect(await registro.reservar(uid, '2026-12-16', T, 2, 900_000)).toBe('reservado');
    expect(await registro.reservar(uid, '2026-12-16', T + 60_000, 2, 900_000)).toBe('espera');
    expect(await registro.reservar(uid, '2026-12-16', T + 900_000, 2, 900_000)).toBe('reservado');
    expect(await registro.reservar(uid, '2026-12-16', T + 2 * 900_000, 2, 900_000)).toBe('tope');
  });

  it('despacharCola de punta a punta: junta lo pendiente en una notificación y no repite', async () => {
    const db = getFirestore();
    const uid = `p-${Date.now()}`;
    const mundoId = mundoDe(uid);
    await db.doc(`usuarios/${uid}`).set({ zonaHoraria: 'America/Argentina/Buenos_Aires' });
    await db.doc(`usuarios/${uid}/dispositivos/d1`).set({ token: 'tok', plataforma: 'web' });
    await db.doc(`mundos/${mundoId}`).set({ miembros: [uid], avisosEnCola: true, ultimaAperturaMs: 0 });
    const sal = db.collection(`mundos/${mundoId}/salida`);
    await sal.doc('a').set(item('consulta-de-miembro', T, { nombre: 'Lucía', motivo: 'nave' }));
    await sal.doc('b').set(item('candidato-nuevo', T));
    const enviados: string[] = [];
    const notificador = { enviar: async (_t: readonly string[], a: { titulo: string }) => (enviados.push(a.titulo), { invalidos: [], aceptados: 1, errores: [] }) };
    const deps = { registro: new RegistroFirestore(db), notificador, bandeja: new BandejaFirestore(db) };
    expect((await despacharCola(deps, mundoId, T)).resultado).toBe('enviado');
    expect((await despacharCola(deps, mundoId, T + 1_000)).resultado).toBe('sin-pendientes');
    expect(enviados).toEqual(['2 novedades en tu empresa']);
    expect((await db.doc(`mundos/${mundoId}`).get()).get('avisosEnCola')).toBe(false);
  });
});
