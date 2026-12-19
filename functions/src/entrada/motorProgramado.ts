import { criteriosDe } from '@light-delay/personas';
import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { ModeloGemini } from '../juego/adaptadores/genkit/modeloGemini.js';
import { BandejaDeCasosFirestore } from '../juego/adaptadores/firestore/bandejaDeCasosFirestore.js';
import { CuotaFirestore } from '../juego/adaptadores/firestore/cuotaFirestore.js';
import { barridoDeAvisos } from '../juego/aplicacion/avisos.js';
import { pasadaDelMotor } from '../juego/aplicacion/motorProgramado.js';
import { BandejaFirestore } from '../juego/adaptadores/firestore/bandejaFirestore.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';
import { despertadorDelProveedor, proveedorDePersonas, reflexionadorDelProveedor } from './despertadorDelProveedor.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { RepositorioFirestore } from '../juego/adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../juego/adaptadores/huella/sha256.js';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Cada 10 minutos pone al día los mundos con eventos vencidos que no están hibernados y despacha los avisos que quedaron en cola. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], schedule: 'every 10 minutes', timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const db = baseDeDatos();
    const ahora = relojDelSistema.ahora().getTime();
    const reloj = () => relojDelSistema.ahora().getTime();
    const personas = new RepositorioDePersonasFirestore(db);
    const modelo = new ModeloGemini(() => GEMINI_API_KEY.value());
    const cuota = new CuotaFirestore(db);
    const r = await pasadaDelMotor(
      new RepositorioConProveedor(new RepositorioFirestore(db), personas, reloj, proveedorDePersonas(personas, modelo, reloj)),
      huellaSha256,
      ahora,
      undefined,
      undefined,
      { reloj: relojDelSistema, cuota, bandeja: new BandejaDeCasosFirestore(db, huellaSha256), reflexionador: reflexionadorDelProveedor(personas, modelo, reloj) },
      { reloj: relojDelSistema, cuota, despertador: despertadorDelProveedor(personas, modelo, reloj), criteriosDe: (mundoId, personaId, ahoraMs) => personas.leer(mundoId, personaId).then((f) => (f ? criteriosDe(f.memoria, ahoraMs) : {})) },
    );
    console.log(JSON.stringify({ motorProgramado: r }));
    const avisos = await barridoDeAvisos({ registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) }, relojDelSistema.ahora().getTime());
    console.log(JSON.stringify({ barridoDeAvisos: avisos }));
  },
);
