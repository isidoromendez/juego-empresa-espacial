import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { pasadaDelMotor } from '../aplicacion/motorProgramado.js';
import { RepositorioFirestore } from '../adaptadores/firestore/repositorioFirestore.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { relojDelSistema } from '../adaptadores/reloj/relojDelSistema.js';

/** Cada 10 minutos pone al día los mundos con eventos vencidos que no están hibernados. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', schedule: 'every 10 minutes', timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    if (getApps().length === 0) initializeApp();
    const r = await pasadaDelMotor(new RepositorioFirestore(getFirestore()), huellaSha256, relojDelSistema.ahora().getTime());
    console.log(JSON.stringify({ motorProgramado: r }));
  },
);
