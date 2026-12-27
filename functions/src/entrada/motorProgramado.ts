import { mundoDe } from '@light-delay/modelo';
import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { ModeloGemini } from '../juego/adaptadores/genkit/modeloGemini.js';
import { barridoDeAvisos } from '../juego/aplicacion/avisos.js';
import { BandejaFirestore } from '../juego/adaptadores/firestore/bandejaFirestore.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';
import { clasificadorDeEventos } from './clasificador.js';
import { correrPasada } from './pasada.js';
import { RelojConDesfase, cuentasConDesfase } from './relojDeAdministrador.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Cada minuto (antes cada 10: lo que un miembro cuenta después de hacer algo, como cómo salió un préstamo, tardaba hasta diez minutos en llegar) pone al día los mundos con eventos vencidos que no están hibernados y despacha los avisos que quedaron en cola. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], schedule: 'every 1 minutes', maxInstances: 1, timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const db = baseDeDatos();
    const modelo = new ModeloGemini(() => GEMINI_API_KEY.value());
    const clasificador = clasificadorDeEventos(() => GEMINI_API_KEY.value(), modelo);
    const r = await correrPasada(db, modelo, relojDelSistema, undefined, clasificador);
    console.log(JSON.stringify({ motorProgramado: r }));
    // Los administradores con el reloj adelantado viven en otra hora: su mundo avanza aparte, con su desfase.
    for (const c of await cuentasConDesfase(db)) {
      const p = await correrPasada(db, modelo, new RelojConDesfase(c.desfaseMs), mundoDe(c.uid), clasificador);
      console.log(JSON.stringify({ motorProgramadoDePrueba: mundoDe(c.uid), ...p }));
    }
    const avisos = await barridoDeAvisos({ registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) }, relojDelSistema.ahora().getTime());
    console.log(JSON.stringify({ barridoDeAvisos: avisos }));
  },
);
