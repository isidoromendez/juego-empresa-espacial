import { describe, expect, it } from 'vitest';
import { RelojConDesfase, cuentasConDesfase, esAdministradorPorUid, leerDesfase, rutaDelDesfase } from './relojDeAdministrador.js';

/** Un Firestore mínimo: documentos por ruta y la lista de ids de `administradores`. */
function falsa(docs: Record<string, Record<string, unknown>>) {
  return {
    doc: (ruta: string) => ({ get: async () => ({ exists: ruta in docs, get: (c: string) => docs[ruta]?.[c] }) }),
    collection: (nombre: string) => ({
      listDocuments: async () => Object.keys(docs).filter((r) => r.startsWith(`${nombre}/`)).map((r) => ({ id: r.slice(nombre.length + 1) })),
    }),
  } as never;
}

describe('reloj de administrador', () => {
  it('suma el desfase a la hora real', () => {
    const r = new RelojConDesfase(0);
    r.sumar(3_600_000);
    r.sumar(60_000);
    expect(r.desfase).toBe(3_660_000);
    expect(r.ahora().getTime() - Date.now()).toBeGreaterThanOrEqual(3_659_900);
  });

  it('solo el administrador tiene desfase, aunque exista el documento de otro', async () => {
    const db = falsa({ 'administradores/adm': { activo: 'si' }, [rutaDelDesfase('adm')]: { desfaseMs: 5_000_000 }, [rutaDelDesfase('otro')]: { desfaseMs: 7_000_000 } });
    expect(await esAdministradorPorUid(db, 'adm')).toBe(true);
    expect(await esAdministradorPorUid(db, 'otro')).toBe(false);
    expect(await leerDesfase(db, 'adm')).toBe(5_000_000);
    expect(await leerDesfase(db, 'otro')).toBe(0);
  });

  it('ignora valores raros guardados y uids con barras', async () => {
    for (const v of [undefined, -1, 1.5, 'x', Number.NaN]) {
      expect(await leerDesfase(falsa({ 'administradores/adm': {}, [rutaDelDesfase('adm')]: { desfaseMs: v } }), 'adm')).toBe(0);
    }
    expect(await esAdministradorPorUid(falsa({}), 'a/b')).toBe(false);
    expect(await leerDesfase(falsa({}), '')).toBe(0);
  });

  it('el segundo plano solo ve a los administradores con el reloj adelantado', async () => {
    const db = falsa({
      'administradores/adm': {},
      'administradores/sin-reloj': {},
      [rutaDelDesfase('adm')]: { desfaseMs: 4_000_000 },
      [rutaDelDesfase('otro')]: { desfaseMs: 9_000_000 },
    });
    expect(await cuentasConDesfase(db)).toEqual([{ uid: 'adm', desfaseMs: 4_000_000 }]);
  });

  it('el documento vive bajo la cuenta', () => {
    expect(rutaDelDesfase('u1')).toBe('usuarios/u1/admin/reloj');
  });
});
