/**
 * Pruebas de las reglas de Firestore. Necesitan el emulador, así que no corren con
 * `npm test`: se corren con `npm run test:reglas` (y en la CI).
 */
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, doc, getDoc, getDocs, orderBy, query, setDoc, serverTimestamp, where } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'light-delay-reglas',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const base = 'mundos/m1';
    await setDoc(doc(db, base), { miembros: ['ana', 'beto'] });
    await setDoc(doc(db, `${base}/nucleo/actual`), { version: 1 });
    await setDoc(doc(db, `${base}/comandos/c1`), { respuesta: {} });
    await setDoc(doc(db, `${base}/salida/s1`), { estado: 'pendiente' });
    await setDoc(doc(db, `${base}/eventos/ev1`), { tipo: 'pedido-nuevo', empresaId: 'e1', enMs: 1 });
    await setDoc(doc(db, `${base}/bandejas/ana`), { sinVer: true, ultimaEnMs: 1 });
    await setDoc(doc(db, `${base}/bandejas/ana/entradas/ev1`), { tipo: 'pedido-nuevo', enMs: 1 });
    await setDoc(doc(db, `${base}/decisionesDeBandeja/ev1`), { tipo: 'pedido-nuevo', enMs: 1 });
    await setDoc(doc(db, `${base}/cacheClasificador/t-pedido-nuevo`), { version: 'x', enMs: 1, calzan: [] });
    await setDoc(doc(db, `${base}/personasPrivado/p1`), { rasgos: { cautela: 0.5 } });
    await setDoc(doc(db, `${base}/lugares/luna`), { nombre: 'Luna' });
    await setDoc(doc(db, `${base}/mercado/x`), { precio: 1 });
    await setDoc(doc(db, `${base}/personas/p1`), { nombre: 'Lucía' });
    await setDoc(doc(db, `${base}/empresas/e1`), { nombre: 'Transportes Lunares', duenoUid: 'ana' });
    await setDoc(doc(db, `${base}/empresas/e1/privado/finanzas`), { caja: 1000 });
    await setDoc(doc(db, `${base}/empresas/e1/legajos/p1`), { nombre: 'Lucía' });
    await setDoc(doc(db, `${base}/empresas/e1/activos/a1`), { matricula: 'LN-CG-0001' });
    await setDoc(doc(db, `${base}/empresas/e1/canales/c1`), { titulo: 'x' });
    await setDoc(doc(db, `${base}/empresas/e1/canales/c1/mensajes/pasado`), { visibleDesde: Timestamp.fromMillis(Date.now() - 60_000) });
    await setDoc(doc(db, `${base}/empresas/e1/canales/c1/mensajes/futuro`), { visibleDesde: Timestamp.fromMillis(Date.now() + 3_600_000) });
  });
});

const como = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

describe('mundos', () => {
  it('la app nunca lee el núcleo, los comandos, la salida, los eventos ni lo privado de las personas', async () => {
    const db = como('ana');
    for (const ruta of ['nucleo/actual', 'comandos/c1', 'salida/s1', 'eventos/ev1', 'bandejas/ana', 'bandejas/ana/entradas/ev1', 'decisionesDeBandeja/ev1', 'cacheClasificador/t-pedido-nuevo', 'personasPrivado/p1']) {
      await assertFails(getDoc(doc(db, `mundos/m1/${ruta}`)));
    }
  });

  it('un miembro lee el mundo y lo público; un extraño o anónimo no', async () => {
    for (const ruta of ['', '/lugares/luna', '/mercado/x', '/personas/p1', '/empresas/e1']) {
      await assertSucceeds(getDoc(doc(como('beto'), `mundos/m1${ruta}`)));
      await assertFails(getDoc(doc(como('zoe'), `mundos/m1${ruta}`)));
      await assertFails(getDoc(doc(como(null), `mundos/m1${ruta}`)));
    }
  });

  it('lo privado de la empresa lo lee solo su dueño, no otro miembro', async () => {
    for (const ruta of ['privado/finanzas', 'legajos/p1', 'activos/a1', 'canales/c1']) {
      await assertSucceeds(getDoc(doc(como('ana'), `mundos/m1/empresas/e1/${ruta}`)));
      await assertFails(getDoc(doc(como('beto'), `mundos/m1/empresas/e1/${ruta}`)));
    }
  });

  it('los mensajes no se leen antes de que llegue la señal', async () => {
    const db = como('ana');
    await assertSucceeds(getDoc(doc(db, 'mundos/m1/empresas/e1/canales/c1/mensajes/pasado')));
    await assertFails(getDoc(doc(db, 'mundos/m1/empresas/e1/canales/c1/mensajes/futuro')));
    await assertFails(getDocs(collection(db, 'mundos/m1/empresas/e1/canales/c1/mensajes')));
  });

  it('con el reloj adelantado (cuenta de prueba) se ven los mensajes que llegan en la hora del mundo', async () => {
    const db = como('ana');
    await assertFails(getDoc(doc(db, 'mundos/m1/empresas/e1/canales/c1/mensajes/futuro')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'usuarios/ana/admin/reloj'), { desfaseMs: 2 * 3_600_000 });
    });
    await assertSucceeds(getDoc(doc(db, 'mundos/m1/empresas/e1/canales/c1/mensajes/futuro')));
    // El desfase es de quien lee: otro miembro no gana nada con el reloj de Ana, y nadie escribe el reloj desde la app.
    await assertFails(getDoc(doc(como('beto'), 'mundos/m1/empresas/e1/canales/c1/mensajes/futuro')));
    await assertSucceeds(getDoc(doc(db, 'usuarios/ana/admin/reloj')));
    await assertFails(getDoc(doc(como('beto'), 'usuarios/ana/admin/reloj')));
    await assertFails(setDoc(doc(db, 'usuarios/ana/admin/reloj'), { desfaseMs: 99 }));
  });

  it('nadie escribe desde la app, ni el dueño', async () => {
    const db = como('ana');
    await assertFails(setDoc(doc(db, 'mundos/m1/empresas/e1/privado/finanzas'), { caja: 999999 }));
    await assertFails(setDoc(doc(db, 'mundos/m1/empresas/e1'), { duenoUid: 'ana', nombre: 'x' }));
    await assertFails(setDoc(doc(db, 'mundos/m1'), { miembros: ['ana', 'zoe'] }));
  });

  it('el dueño crea notas válidas y no otras', async () => {
    const nota = (db: ReturnType<typeof como>, datos: Record<string, unknown>, id = 'n1') =>
      setDoc(doc(db, `mundos/m1/empresas/e1/legajos/p1/notas/${id}`), datos);
    await assertSucceeds(nota(como('ana'), { texto: 'Siempre llega tarde', creadoEn: serverTimestamp() }));
    await assertFails(nota(como('beto'), { texto: 'hola', creadoEn: serverTimestamp() }, 'n2'));
    await assertFails(nota(como('ana'), { texto: '', creadoEn: serverTimestamp() }, 'n3'));
    await assertFails(nota(como('ana'), { texto: 'x', creadoEn: serverTimestamp(), extra: 1 }, 'n4'));
  });
});

describe('mensajes por consulta', () => {
  const ruta = 'mundos/m1/empresas/e1/canales/c1/mensajes';
  const ahora = () => Timestamp.fromMillis(Date.now());

  it('la consulta que acota por la hora actual funciona; la que no, se rechaza', async () => {
    const db = como('ana');
    await assertSucceeds(getDocs(query(collection(db, ruta), where('visibleDesde', '<=', ahora()), orderBy('visibleDesde'))));
    await assertFails(getDocs(query(collection(db, ruta), orderBy('visibleDesde'))));
    await assertFails(getDocs(query(collection(db, ruta), where('visibleDesde', '<=', Timestamp.fromMillis(Date.now() + 3_600_000)))));
  });
});

describe('legajo', () => {
  it('el dueño lista sus notas ordenadas y otro miembro no las ve', async () => {
    const ruta = 'mundos/m1/empresas/e1/legajos/p1/notas';
    await setDoc(doc(como('ana'), `${ruta}/n1`), { texto: 'Siempre llega tarde', creadoEn: serverTimestamp() });
    await assertSucceeds(getDocs(query(collection(como('ana'), ruta), orderBy('creadoEn', 'desc'))));
    await assertFails(getDocs(query(collection(como('beto'), ruta), orderBy('creadoEn', 'desc'))));
  });
});

describe('usuarios', () => {
  it('cada uno lee solo lo suyo', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'usuarios/ana'), { nombre: 'Ana' }));
    await assertSucceeds(getDoc(doc(como('ana'), 'usuarios/ana')));
    await assertFails(getDoc(doc(como('beto'), 'usuarios/ana')));
  });
});


describe('dispositivos con push', () => {
  const token = 'x'.repeat(40);
  const valido = () => ({ token, plataforma: 'web', actualizadoEn: serverTimestamp() });

  it('cada persona registra, lee y quita los suyos', async () => {
    const db = como('ana');
    await assertSucceeds(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), valido()));
    await assertSucceeds(getDoc(doc(db, 'usuarios/ana/dispositivos/d1')));
    await assertSucceeds(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), valido()));
  });

  it('no se tocan los de otra persona ni sin sesión', async () => {
    await assertFails(setDoc(doc(como('beto'), 'usuarios/ana/dispositivos/d1'), valido()));
    await assertFails(getDoc(doc(como('beto'), 'usuarios/ana/dispositivos/d1')));
    await assertFails(setDoc(doc(como(null), 'usuarios/ana/dispositivos/d1'), valido()));
  });

  it('rechaza campos de más, tokens cortos, plataformas raras y horas inventadas', async () => {
    const db = como('ana');
    await assertFails(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), { ...valido(), extra: 1 }));
    await assertFails(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), { ...valido(), token: 'corto' }));
    await assertFails(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), { ...valido(), plataforma: 'tostadora' }));
    await assertFails(setDoc(doc(db, 'usuarios/ana/dispositivos/d1'), { ...valido(), actualizadoEn: Timestamp.fromMillis(0) }));
  });

  it('el tope diario de avisos no se lee ni se escribe desde la app', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'usuarios/ana/avisosDia/2026-12-13'), { enviados: 1 }));
    await assertFails(getDoc(doc(como('ana'), 'usuarios/ana/avisosDia/2026-12-13')));
    await assertFails(setDoc(doc(como('ana'), 'usuarios/ana/avisosDia/2026-12-13'), { enviados: 0 }));
  });
});

describe('bandeja de casos no cubiertos', () => {
  it('ni se lee ni se escribe desde la app, esté quien esté', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'casosNoCubiertos/pedidos__cliente__nivel-de-consulta'), { mundos: 3 }));
    await assertFails(getDoc(doc(como('ana'), 'casosNoCubiertos/pedidos__cliente__nivel-de-consulta')));
    await assertFails(setDoc(doc(como('ana'), 'casosNoCubiertos/x'), { mundos: 1 }));
    await assertFails(setDoc(doc(como('ana'), 'casosNoCubiertos/x/contados/y'), { enMs: 1 }));
    await assertFails(getDocs(collection(como('ana'), 'casosNoCubiertos')));
  });
});

describe('proveedor de personas y respaldos', () => {
  it('ni se leen ni se escriben desde la app, ni siquiera por el dueño del mundo', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'proveedorPersonas/m1/personas/p1'), { datos: '{}', estado: 'activa' });
      await setDoc(doc(db, 'proveedorPersonas/m1/personas/p1/registro/r1'), { enMs: 1 });
      await setDoc(doc(db, 'proveedorPersonas/m1/idempotencia/k1'), { respuesta: '{}', enMs: 1 });
      await setDoc(doc(db, 'respaldos/m1/copias/t1'), { datos: '{}' });
    });
    for (const ruta of ['proveedorPersonas/m1/personas/p1', 'proveedorPersonas/m1/personas/p1/registro/r1', 'proveedorPersonas/m1/idempotencia/k1', 'respaldos/m1/copias/t1']) {
      await assertFails(getDoc(doc(como('ana'), ruta)));
      await assertFails(setDoc(doc(como('ana'), ruta), { x: 1 }));
      await assertFails(getDoc(doc(como(null), ruta)));
    }
    await assertFails(getDocs(collection(como('ana'), 'proveedorPersonas/m1/personas')));
  });
});

describe('plataforma detenida', () => {
  it('cualquiera que ingresó lee el estado; nadie lo escribe', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'plataforma/estado'), { estado: 'activa', pausaAcumuladaMs: 0 }));
    await assertSucceeds(getDoc(doc(como('ana'), 'plataforma/estado')));
    await assertFails(getDoc(doc(como(null), 'plataforma/estado')));
    await assertFails(setDoc(doc(como('ana'), 'plataforma/estado'), { estado: 'activa', pausaAcumuladaMs: 0 }));
  });

  it('con la plataforma detenida el tiempo del mundo no corre: un mensaje que iba a llegar después sigue oculto', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'plataforma/estado'), { estado: 'detenida', pausaAcumuladaMs: 0, detenidaEnMs: Date.now() - 1_000 }));
    await assertFails(getDoc(doc(como('ana'), 'mundos/m1/empresas/e1/canales/c1/mensajes/futuro')));
  });

  it('una pausa terminada atrasa la hora del mundo: con una pausa corta lo que llegó hace un minuto se ve; con una más larga todavía no', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'plataforma/estado'), { estado: 'activa', pausaAcumuladaMs: 30_000 }));
    await assertSucceeds(getDoc(doc(como('ana'), 'mundos/m1/empresas/e1/canales/c1/mensajes/pasado')));
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'plataforma/estado'), { estado: 'activa', pausaAcumuladaMs: 120_000 }));
    await assertFails(getDoc(doc(como('ana'), 'mundos/m1/empresas/e1/canales/c1/mensajes/pasado')));
  });
});
