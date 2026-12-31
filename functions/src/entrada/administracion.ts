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
import { defineSecret } from 'firebase-functions/params';
import { PlataformaFirestore } from '../juego/adaptadores/firestore/plataformaFirestore.js';

const CLAVE_DE_REANUDACION = defineSecret('CLAVE_DE_REANUDACION');

/**
 * Consultas de la aplicación de administración (idea 10; solo lectura, salvo eliminar un mundo con confirmación). Solo contesta si el uid de quien llama
 * (con cualquier forma de ingreso) está en `administradores/`. App Check obligatorio, como `comando`. No usa IA ni modifica el mundo.
 */
export const administracion = onCall({ region: 'us-central1', secrets: [CLAVE_DE_REANUDACION], enforceAppCheck: true, memory: '256MiB', timeoutSeconds: 30, concurrency: 20, minInstances: 0 }, async (peticion) => {
  const db = baseDeDatos();
  const token = peticion.auth?.token;
  try {
    return await consultarAdministracion(
      { reloj: { ahora: () => new Date() }, plataforma: new PlataformaFirestore(db), claveDeReanudacion: () => CLAVE_DE_REANUDACION.value(), repositorio: new RepositorioFirestore(db), administracion: new AdministracionFirestore(db), bandeja: new BandejaDeEventosFirestore(db), fichas: new FichasParaAdministracionFirestore(db), cajas: (mundoId) => new RepositorioDeOrganizacionesFirestore(db).listar(mundoId).then((os) => Object.fromEntries(os.map((o) => [o.id, o.caja]))), correos: async (uids) => {
        const salida: Record<string, string> = {};
        for (let i = 0; i < uids.length; i += 100) {
          const r = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
          for (const u of r.users) if (u.email) salida[u.uid] = u.email;
        }
        return salida;
      }, iaDelDueno: async (uid, dia) => {
          const cfg = (await db.doc(`usuarios/${uid}/ia/config`).get()).data();
          const admin = (await db.doc(`administradores/${uid}`).get()).exists;
          const uso = (await db.doc(`usuarios/${uid}/usoIA/${dia}`).get()).data();
          return [
            { etiqueta: 'Dueño (uid)', valor: uid },
            { etiqueta: 'Es administrador', valor: admin ? 'sí (sin IA propia usa la de la casa)' : 'no' },
            { etiqueta: 'IA propia', valor: cfg ? JSON.stringify({ proveedor: cfg.proveedor, modelo: cfg.modelo, estado: cfg.estado ?? 'ok', mensaje: cfg.mensaje, ultimos4: cfg.ultimos4, actualizadoMs: cfg.actualizadoMs }, null, 2) : 'No cargó una IA propia' },
            { etiqueta: `Uso de IA de hoy (${dia}, hora UTC)`, valor: uso ? JSON.stringify(uso, null, 2) : 'Sin llamadas hoy' },
          ];
        }, perilla: (mundoId, perilla, enMs, accionId) => aplicarPerilla(new ProveedorDeOrganizaciones(new RepositorioDeOrganizacionesFirestore(db), { mover: () => Promise.resolve('sin-saldo' as const) }), mundoId, perilla, enMs, accionId), tablero: async (mundoId, personaIds) => {
          const personas = new RepositorioDePersonasFirestore(db);
          const enPersonas = (await Promise.all(personaIds.map((id) => personas.saldoDe(mundoId, id).catch(() => 0)))).reduce((s, x) => s + x, 0);
          return [{ titulo: 'Tablero económico', filas: [...tableroEconomico(await new RepositorioDeOrganizacionesFirestore(db).listar(mundoId), enPersonas).filas] }];
        } },
      { uid: peticion.auth?.uid, email: token?.email, ingresoEnSeg: typeof token?.auth_time === 'number' ? token.auth_time : undefined },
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
