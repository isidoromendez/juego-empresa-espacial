import { getAuth } from 'firebase-admin/auth';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { AdministracionFirestore } from '../juego/adaptadores/firestore/administracionFirestore.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { BandejaDeEventosFirestore } from '../juego/adaptadores/firestore/bandejaDeEventosFirestore.js';
import { RepositorioFirestore } from '../juego/adaptadores/firestore/repositorioFirestore.js';
import { consultarAdministracion } from '../juego/aplicacion/administracion.js';
import { ErrorDeComando } from '../juego/aplicacion/ejecutarComando.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { tableroEconomico } from '../organizaciones/aplicacion/tablero.js';
import { aplicarPerilla } from '../organizaciones/aplicacion/perillas.js';
import { ProveedorDeOrganizaciones, RepositorioDeOrganizacionesFirestore } from '../organizaciones/index.js';
import { FichasParaAdministracionFirestore } from './fichasAdmin.js';

/**
 * Consultas de la aplicación de administración (idea 10; solo lectura, salvo eliminar un mundo con confirmación). Solo contesta si el uid de quien llama
 * (con cualquier forma de ingreso) está en `administradores/`. App Check obligatorio, como `comando`. No usa IA ni modifica el mundo.
 */
export const administracion = onCall({ region: 'us-central1', enforceAppCheck: true, memory: '256MiB', timeoutSeconds: 30, concurrency: 20, minInstances: 0 }, async (peticion) => {
  const db = baseDeDatos();
  const token = peticion.auth?.token;
  try {
    return await consultarAdministracion(
      { reloj: { ahora: () => new Date() }, repositorio: new RepositorioFirestore(db), administracion: new AdministracionFirestore(db), bandeja: new BandejaDeEventosFirestore(db), fichas: new FichasParaAdministracionFirestore(db), cajas: (mundoId) => new RepositorioDeOrganizacionesFirestore(db).listar(mundoId).then((os) => Object.fromEntries(os.map((o) => [o.id, o.caja]))), correos: async (uids) => {
        const salida: Record<string, string> = {};
        for (let i = 0; i < uids.length; i += 100) {
          const r = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
          for (const u of r.users) if (u.email) salida[u.uid] = u.email;
        }
        return salida;
      }, perilla: (mundoId, perilla, enMs, accionId) => aplicarPerilla(new ProveedorDeOrganizaciones(new RepositorioDeOrganizacionesFirestore(db), { mover: () => Promise.resolve('sin-saldo' as const) }), mundoId, perilla, enMs, accionId), tablero: async (mundoId, personaIds) => {
          const personas = new RepositorioDePersonasFirestore(db);
          const enPersonas = (await Promise.all(personaIds.map((id) => personas.saldoDe(mundoId, id).catch(() => 0)))).reduce((s, x) => s + x, 0);
          return [{ titulo: 'Tablero económico', filas: [...tableroEconomico(await new RepositorioDeOrganizacionesFirestore(db).listar(mundoId), enPersonas).filas] }];
        } },
      { uid: peticion.auth?.uid, email: token?.email },
      peticion.data,
    );
  } catch (e) {
    if (e instanceof ErrorDeComando) {
      const codigo = { 'no-autenticado': 'unauthenticated', 'pedido-invalido': 'invalid-argument', 'sin-partida': 'not-found', 'no-permitido': 'permission-denied' } as const;
      throw new HttpsError(codigo[e.codigo], e.message);
    }
    throw e;
  }
});
