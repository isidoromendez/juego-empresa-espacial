import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase.js';

/** El nombre de la empresa del jugador, en vivo: aparece apenas crea la partida. `null` mientras no hay empresa o no se puede leer. */
export function useNombreDeEmpresa(uid: string): string | null {
  const [nombre, setNombre] = useState<string | null>(null);

  useEffect(() => {
    return onSnapshot(
      doc(db, `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`),
      (d) => setNombre(d.exists() ? (typeof d.get('nombre') === 'string' ? (d.get('nombre') as string) : null) : null),
      // Sin mundo las reglas niegan la lectura: es lo mismo que no tener empresa.
      () => setNombre(null),
    );
  }, [uid]);

  return nombre;
}
