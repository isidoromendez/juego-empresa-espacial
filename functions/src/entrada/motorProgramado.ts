import { onSchedule } from 'firebase-functions/v2/scheduler';
import { pasadaDelMotor } from '../aplicacion/motorProgramado.js';
import { baseDeDatos } from '../adaptadores/firestore/baseDeDatos.js';
import { RepositorioFirestore } from '../adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';

/** Cada 10 minutos pone al día los mundos con eventos vencidos que no están hibernados. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', schedule: 'every 10 minutes', timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const db = baseDeDatos();
    const r = await pasadaDelMotor(new RepositorioFirestore(db), huellaSha256, relojDelSistema.ahora().getTime());
    console.log(JSON.stringify({ motorProgramado: r }));
  },
);
