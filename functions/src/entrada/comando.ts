import { ProveedorDeActivos, RepositorioDeActivosFirestore, forzarImprevisto } from '../activos/index.js';
import { EMPRESA_DEL_JUGADOR } from '@light-delay/motor';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioDeOrganizacionesFirestore } from '../organizaciones/index.js';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { ErrorDeComando, ejecutarComando } from '../juego/aplicacion/ejecutarComando.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { CuotaFirestore } from '../juego/adaptadores/firestore/cuotaFirestore.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { RepositorioFirestore } from '../juego/adaptadores/firestore/repositorioFirestore.js';
import { comoSeMostroEnLaEntrevista, costumbresDe, criteriosDe } from '@light-delay/personas';
import { despertadorDelProveedor, proveedorDePersonas } from './despertadorDelProveedor.js';
import { huellaSha256 } from '../juego/adaptadores/huella/sha256.js';
import { RelojConDesfase, esAdministradorPorUid, guardarDesfase, leerDesfase } from './relojDeAdministrador.js';
import { enMundo } from '../juego/puertos/contextoDeMundo.js';
import { iaPorJugador } from './iaPorJugador.js';
import { correrPasada } from './pasada.js';
import { mundoDe } from '@light-delay/modelo';
import { exigirPlataformaActiva } from './plataforma.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Única puerta de entrada de los comandos del jugador (docs/arquitectura-backend.md, sección 2).
 *  App Check obligatorio: solo la PWA real puede llamarla. */
export const comando = onCall(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], enforceAppCheck: true, memory: '512MiB', timeoutSeconds: 30, concurrency: 80, minInstances: 0 },
  async (peticion) => {
    const db = baseDeDatos();
    const plataforma = await exigirPlataformaActiva(db);
    const personas = new RepositorioDePersonasFirestore(db);
    const ia = iaPorJugador(db, () => GEMINI_API_KEY.value());
    const modelo = ia.modelo;
    const uid = peticion.auth?.uid;
    // Los administradores pueden tener el reloj de su mundo adelantado; el resto usa la hora real.
    const reloj = new RelojConDesfase(uid ? await leerDesfase(db, uid) : 0, plataforma.pausaAcumuladaMs);
    const ahora = () => reloj.ahora().getTime();
    try {
      return await enMundo(uid ? mundoDe(uid) : '', () => ejecutarComando(uid, peticion.data, {
        reloj,
        pruebas: {
          adelantarReloj: async (quien, ms) => {
            if (!(await esAdministradorPorUid(db, quien))) throw new ErrorDeComando('no-permitido', 'Solo un administrador puede adelantar el reloj.');
            reloj.sumar(ms);
            await guardarDesfase(db, quien, reloj.desfase);
            // El segundo plano de este mundo corre ya con la hora nueva, así se ven los efectos sin esperar la pasada de cada 10 minutos.
            await correrPasada(db, modelo, reloj, (id) => id === mundoDe(quien), ia.clasificador, ia.iaDelMundo).catch(() => undefined);
            return reloj.desfase;
          },
          forzarImprevisto: async (quien, tipo, objetivoId, ahoraMs) => {
            if (!(await esAdministradorPorUid(db, quien))) throw new ErrorDeComando('no-permitido', 'Solo un administrador puede forzar un imprevisto.');
            return forzarImprevisto(new ProveedorDeActivos(new RepositorioDeActivosFirestore(db)), mundoDe(quien), { tipo, objetivoId, empresaId: EMPRESA_DEL_JUGADOR, ahoraMs });
          },
        },
        repositorio: new RepositorioConProveedor(new RepositorioFirestore(db), personas, ahora, proveedorDePersonas(personas, modelo, ahora), proveedorDeOrganizaciones(new RepositorioDeOrganizacionesFirestore(db), personas), new ProveedorDeActivos(new RepositorioDeActivosFirestore(db))),
        huella: huellaSha256,
        cuota: new CuotaFirestore(db),
        avisos: { registro: new RegistroFirestore(db), notificador: new NotificadorFcm() },
        entrevistaDe: async (mundoId, personaId) => {
          const f = await personas.leer(mundoId, personaId);
          return f ? comoSeMostroEnLaEntrevista(f.defectos) : null;
        },
        costumbresDe: (mundoId, personaId, ahoraMs) => personas.leer(mundoId, personaId).then((f) => (f ? costumbresDe(f.memoria, ahoraMs) : {})),
        criteriosDe: (mundoId, personaId, ahoraMs) => personas.leer(mundoId, personaId).then((f) => (f ? criteriosDe(f.memoria, ahoraMs) : {})),
        modelo,
        iaDelJugador: async (quien) => { const r = await modelo.resolver(mundoDe(quien)); return r.tipo === 'ninguna' ? { ok: false, motivo: r.motivo } : { ok: true }; },
        despertador: despertadorDelProveedor(personas, modelo, ahora),
      }));
    } catch (e) {
      if (e instanceof ErrorDeComando) {
        const codigo = { 'no-autenticado': 'unauthenticated', 'pedido-invalido': 'invalid-argument', 'sin-partida': 'failed-precondition', 'no-permitido': 'permission-denied' } as const;
        throw new HttpsError(codigo[e.codigo], e.message, { codigo: e.codigo });
      }
      throw e;
    }
  },
);
