/* global console, process */
// Lectura de Firestore, solo lectura, para inspeccionar el mundo de prueba.
// Uso: node tools/leer-firestore.mjs <ruta> [filtro]
//   ruta:   documento o colección, ej. mundos/<id>/nucleo/actual o mundos/<id>/comandos
//   filtro: ruta con puntos dentro del JSON de nucleo/actual.datos, ej. mundo.empresas.e-jugador
// Solo lee mundos de la lista MUNDOS_PERMITIDOS (el mundo de prueba de Claude).
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const MUNDOS_PERMITIDOS = ['m-wsZfs0Z7BdhLqWuwc2kAcgkEkcb2'];
const MAX_CARACTERES = 60000;

const [ruta, filtro] = process.argv.slice(2);
if (!ruta) {
  console.error('Falta la ruta.');
  process.exit(1);
}
const partes = ruta.split('/').filter(Boolean);
if (partes[0] !== 'mundos' || !MUNDOS_PERMITIDOS.includes(partes[1] ?? '')) {
  console.error(`Ruta no permitida. Solo: mundos/{${MUNDOS_PERMITIDOS.join('|')}}/...`);
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId: 'light-delay' });
const db = getFirestore();

function enriquecer(datos) {
  // nucleo/actual guarda el mundo serializado como texto: lo expandimos para poder leerlo.
  if (datos && typeof datos.datos === 'string') {
    try {
      return { ...datos, datos: JSON.parse(datos.datos) };
    } catch {
      return datos;
    }
  }
  return datos;
}

function elegir(valor, camino) {
  return camino.split('.').filter(Boolean).reduce((v, k) => (v == null ? v : v[k]), valor);
}

function mostrar(objeto) {
  const texto = JSON.stringify(objeto, null, 2) ?? 'undefined';
  console.log(texto.length > MAX_CARACTERES ? `${texto.slice(0, MAX_CARACTERES)}\n… (cortado)` : texto);
}

if (partes.length % 2 === 0) {
  const doc = await db.doc(ruta).get();
  if (!doc.exists) {
    console.log('(el documento no existe)');
  } else {
    const datos = enriquecer(doc.data());
    // El filtro se aplica sobre el JSON expandido de `datos` si existe, y si no sobre el documento.
    const base = datos && typeof datos.datos === 'object' ? datos.datos : datos;
    mostrar(filtro ? elegir(base, filtro) : datos);
  }
} else {
  const lista = await db.collection(ruta).limit(50).get();
  mostrar(lista.docs.map((d) => ({ id: d.id, ...enriquecer(d.data()) })));
}
