import { ProveedorDeActivos, RepositorioDeActivosFirestore } from '../activos/index.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioDeOrganizacionesFirestore } from '../organizaciones/index.js';
import { comoSeMostroEnLaEntrevista, criteriosDe } from '@light-delay/personas';
import type { Firestore } from 'firebase-admin/firestore';
import type { ClasificadorDeEventos } from '../juego/puertos/clasificadorDeEventos.js';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import { BandejaDeEventosFirestore } from '../juego/adaptadores/firestore/bandejaDeEventosFirestore.js';
import { BandejaDeCasosFirestore } from '../juego/adaptadores/firestore/bandejaDeCasosFirestore.js';
import { CuotaFirestore } from '../juego/adaptadores/firestore/cuotaFirestore.js';
import { RepositorioFirestore } from '../juego/adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../juego/adaptadores/huella/sha256.js';
import { type ResumenDePasada, pasadaDelMotor } from '../juego/aplicacion/motorProgramado.js';
import type { Reloj } from '../juego/puertos/reloj.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { despertadorDelProveedor, proveedorDePersonas, reflexionadorDelProveedor } from './despertadorDelProveedor.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

/**
 * Una pasada del segundo plano con el reloj dado. Con `leToca` solo avanza los mundos que le tocan a ese reloj (ver `pasadasPorReloj`:
 * cada mundo vive en un solo reloj). Con un clasificador, los eventos nuevos pasan por el router de la bandeja.
 */
export async function correrPasada(db: Firestore, modelo: ModeloIA, reloj: Reloj, leToca?: (mundoId: string) => boolean, clasificador?: ClasificadorDeEventos, iaDelMundo?: (mundoId: string) => Promise<boolean>): Promise<ResumenDePasada> {
  const ahora = () => reloj.ahora().getTime();
  const personas = new RepositorioDePersonasFirestore(db);
  const cuota = new CuotaFirestore(db);
  const base = new RepositorioConProveedor(new RepositorioFirestore(db), personas, ahora, proveedorDePersonas(personas, modelo, ahora), proveedorDeOrganizaciones(new RepositorioDeOrganizacionesFirestore(db), personas), new ProveedorDeActivos(new RepositorioDeActivosFirestore(db)));
  const repo = leToca === undefined ? base : soloLosQueLeTocan(base, leToca);
  const bandejaDeEventos = new BandejaDeEventosFirestore(db);
  return pasadaDelMotor(
    repo,
    huellaSha256,
    ahora(),
    undefined,
    undefined,
    { reloj, cuota, bandeja: new BandejaDeCasosFirestore(db, huellaSha256), reflexionador: reflexionadorDelProveedor(personas, modelo, ahora) },
    { reloj, cuota, despertador: despertadorDelProveedor(personas, modelo, ahora), criteriosDe: (mundoId, personaId, ahoraMs) => personas.leer(mundoId, personaId).then((f) => (f ? criteriosDe(f.memoria, ahoraMs) : {})), entrevistaDe: async (mundoId, personaId) => { const f = await personas.leer(mundoId, personaId); return f ? comoSeMostroEnLaEntrevista(f.defectos) : null; } },
    clasificador ? { clasificador, cache: bandejaDeEventos, huella: huellaSha256, bandeja: bandejaDeEventos } : undefined,
    iaDelMundo,
  );
}

/** El mismo repositorio, pero la búsqueda de mundos pendientes solo devuelve los que le tocan a esta pasada. */
function soloLosQueLeTocan(repo: RepositorioConProveedor, leToca: (mundoId: string) => boolean): RepositorioConProveedor {
  return new Proxy(repo, {
    get(objetivo, propiedad) {
      if (propiedad === 'mundosConEventosVencidos') {
        return async (ahoraMs: number) => (await objetivo.mundosConEventosVencidos(ahoraMs)).filter((m) => leToca(m.mundoId));
      }
      if (propiedad === 'mundosConEventosSinEnrutar') {
        return async () => (await objetivo.mundosConEventosSinEnrutar()).filter((id) => leToca(id));
      }
      const v: unknown = Reflect.get(objetivo, propiedad, objetivo);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(objetivo) : v;
    },
  });
}
