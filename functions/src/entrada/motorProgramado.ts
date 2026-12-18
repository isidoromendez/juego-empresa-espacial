import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { ModeloGemini } from '../adaptadores/genkit/modeloGemini.js';
import { BandejaDeCasosFirestore } from '../adaptadores/firestore/bandejaDeCasosFirestore.js';
import { CuotaFirestore } from '../adaptadores/firestore/cuotaFirestore.js';
import { barridoDeAvisos } from '../aplicacion/avisos.js';
import { pasadaDelMotor } from '../aplicacion/motorProgramado.js';
import { BandejaFirestore } from '../adaptadores/firestore/bandejaFirestore.js';
import { baseDeDatos } from '../adaptadores/firestore/baseDeDatos.js';
import { NotificadorFcm } from '../adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../adaptadores/firestore/registroFirestore.js';
import { RepositorioFirestore } from '../adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Cada 10 minutos pone al día los mundos con eventos vencidos que no están hibernados y despacha los avisos que quedaron en cola. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], schedule: 'every 10 minutes', timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const db = baseDeDatos();
    const ahora = relojDelSistema.ahora().getTime();
    const r = await pasadaDelMotor(new RepositorioFirestore(db), huellaSha256, ahora, undefined, undefined, { reloj: relojDelSistema, cuota: new CuotaFirestore(db), bandeja: new BandejaDeCasosFirestore(db, huellaSha256), modelo: new ModeloGemini(() => GEMINI_API_KEY.value()) });
    console.log(JSON.stringify({ motorProgramado: r }));
    const avisos = await barridoDeAvisos({ registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) }, relojDelSistema.ahora().getTime());
    console.log(JSON.stringify({ barridoDeAvisos: avisos }));
  },
);
