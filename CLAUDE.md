# Instrucciones para Claude

Este repo es el diseño y el código de Light Delay, un juego conversacional de gestión de una empresa espacial. Lo empezó Isidoro en una charla por voz el 28/11/2026. La arquitectura está aprobada (ver `docs/arquitectura.md`); el plan por PR está en `docs/plan-de-implementacion.md` (propuesta).

- Leé primero `README.md` y después `docs/`. `docs/preguntas-abiertas.md` tiene lo que falta decidir.
- **Diseño integral del 26/12/2026:** antes de diseñar o construir leé `docs/arquitectura-activos.md`; su sección 0 son los principios de diseño (meta decisiones) que valen para todo el juego y las secciones 1 en adelante lo decidido sobre activos, organizaciones, economía cerrada, vuelo único, acuerdos e imprevistos. Se construye en capas con un solo push al final y sin implementar nada que Isidoro no haya pedido.
- Idioma: castellano rioplatense.
- Distinguí siempre lo que **decidió Isidoro** de lo que es **propuesta**: en los documentos, lo propuesto está marcado como "(propuesta)". No conviertas una propuesta en decisión sin que él la confirme.
- **Sin parches (Isidoro, 29/12/2026, instrucción firme):** toda solución es un patrón común que vale para todos los miembros y casos; no se arreglan casos sueltos. Si algo no se puede resolver con un patrón común, se le dice a Isidoro y él lo autoriza antes de hacerlo. Nunca se aplica un parche por cuenta propia, tampoco uno chico.
- **Eje central (Isidoro, 16/12/2026):** los miembros del equipo deciden como personas (según su puesto, personalidad y relación con el dueño: resuelven solos, consultan, deducen o delegan), no con reglas fijas ni elecciones estrictas. Ante una duda de diseño del tipo "¿qué hace el juego cuando…?", no inventes una regla: la respuesta es "depende del miembro" (`docs/agentes.md`). Si dudás, preguntale a Isidoro.
- Reglas firmes de diseño: rubro libre (la logística es solo un ejemplo), ciencia dura, sandbox sin final, tiempo real, PWA mobile-first, agentes que toman la iniciativa y la demora de señal según la posición de cada uno.
- Para cambios, usá ramas y pull requests.

## Código

Monorepo con npm workspaces (Node 22, TypeScript estricto). Hoy tiene `packages/motor` (motor puro y determinístico; usa `astronomy-engine` para las efemérides), `packages/modelo` (contrato entre la PWA y las funciones, con zod), `functions` (Cloud Functions 2.ª generación, con la función `comando`) y `apps/pwa` (React + Vite, instalable).

- `npm install`: instala todo.
- `npm test`: tests con Vitest y después el test de arquitectura. `npm run test:watch` para desarrollo.
- `npm run arquitectura`: dependency-cruiser; rompe si se violan las capas (`.dependency-cruiser.cjs`). Regla: `entrada → aplicacion → (motor, puertos)`; `adaptadores → puertos`; el motor y el modelo no importan Firebase. Las capas del módulo del juego viven en `functions/src/juego/` (`aplicacion`, `puertos`, `adaptadores`); `entrada` es la única pieza que conecta los módulos. Desde la etapa 2 (docs/arquitectura-miembros-y-modelos.md) hay dos paquetes más: `packages/comun` (azar) y `packages/personas` (dominio del proveedor de personas), y `packages/contrato` (contrato entre los dos módulos y topes de seguridad, todos en `topes.ts`). El motor todavía importa `personas` desde una lista de deuda explícita en `.dependency-cruiser.cjs`.
- Una partida nueva trae solo a un asistente (el primer miembro, que nace del motor de miembros), una nave alquilada y el préstamo inicial del banco; no trae RRHH. Los tests parten de una empresa con piloto y gerente escritos a mano: `crearPartida({ equipoInicial })` los acepta (`packages/motor/src/equipoDePrueba.ts`) y los tests de `functions` y de prompts ven el motor a través de `motorDePrueba.ts` (alias en `vitest.config.ts` y `vitest.prompts.config.ts`), que los agrega por defecto. En el producto no existen.
- `npm run emuladores`: emulador de Functions y Auth (en otra terminal, la PWA con `VITE_EMULADORES=true`). Probar la conexión abriendo la PWA con `#diagnostico` en la dirección.
- **Simulación de punta a punta** (`functions/src/entrada/simulacionDeUnAno.test.ts`, corre con `npm test`): avanza el mundo en memoria con el router, los despertares y las compras reales y un gerente simulado que decide leyendo SOLO lo que el juego le muestra; falla si una nave queda varada. Cada flujo nuevo (o texto que le muestre datos a un miembro) tiene que pasar por ahí antes de empujar: los callejones se cazan en local, no en producción.
- `npm run lint`: ESLint.
- `npm run build`: compila los paquetes y la PWA.
- `npm run dev -w @light-delay/pwa`: PWA en desarrollo.
- Un PR por ítem del plan, con la plantilla de `.github/pull_request_template.md`. CI en verde antes de mergear.
- **Ahorro permanente de minutos de GitHub Actions (Isidoro, 25/12/2026: "hazlo siempre", no solo hasta que se renueve el plan):** minimizar siempre el uso. Probar todo en local (`npm run lint`, `npm test`, `npm run build`) antes de empujar; juntar cambios en menos PRs; no correr `probar-prompts` salvo que cambie un prompt o su esquema; los cambios solo de `docs/` o `.md` no disparan `ci` ni `deploy` (`paths-ignore`); un push nuevo a un PR cancela la corrida anterior.
- El motor no importa Firebase ni usa reloj o azar globales: todo entra por parámetros.
- Las funciones se empaquetan con esbuild en `functions/lib/index.cjs` (incluye `modelo`; solo `firebase-*` quedan afuera). Por eso `functions/package.json` no lista paquetes del monorepo: Firebase instala en la nube con npm, que no los conoce.

## Despliegue

- La PWA se publica en Firebase Hosting (`light-delay.web.app`); la configuración está en `firebase.json` y `.firebaserc`.
- `ci.yml` (cada PR) corre lint, build y tests y, si existe el secreto `FIREBASE_SERVICE_ACCOUNT_LIGHT_DELAY`, publica un preview por 7 días y comenta el link. `deploy.yml` (cada merge a `main`) repite las pruebas y publica en producción.
- Sin ese secreto los workflows igual pasan las pruebas, pero no publican. Es la clave de la cuenta de servicio `github-deploy@light-delay.iam.gserviceaccount.com` ("light-delay github deploy"), creada desde la consola de Google Cloud; por ahora solo tiene permisos de Hosting (Firebase Hosting Admin, Cloud Run Viewer y API Keys Viewer). Para desplegar funciones, reglas o usar Secret Manager hay que sumarle esos roles.

## Inspección del mundo de prueba

El workflow `leer-firestore.yml` (se dispara a mano, solo lectura) corre `tools/leer-firestore.mjs` con la cuenta de servicio de deploy, que necesita el rol "Lector de Cloud Datastore". Solo permite leer el mundo de prueba de Claude (lista `MUNDOS_PERMITIDOS` del script). Es el único workflow de este tipo: para mirar otra cosa se cambia la `ruta`/`filtro`, no se crean workflows nuevos.

## Prueba de prompts contra Gemini real

Los tests (`npm test`) usan un modelo falso. Para ver que los prompts reales y el código de la app son compatibles hay un segundo circuito: `functions/prompts/*.prompt.ts`, que usa los mismos constructores de prompt y esquemas que la app contra Gemini de verdad, imprime lo que vio y contestó el modelo, y falla si la respuesta no pasa el esquema o no la puede aplicar el motor. Se corre con el workflow `probar-prompts` (a mano, con un filtro opcional; necesita el secreto `GEMINI_API_KEY` en GitHub) o con `npm run test:prompts` con la clave en el entorno. Sin clave se saltea. No corre en cada PR porque cuesta. Para un prompt nuevo: sumá un `it` en `prompts.prompt.ts` armado con el código de la app, nunca con prompts copiados a mano. Cada vez que cambies un prompt o su esquema, corré los dos circuitos.
- **Ante una duda (Isidoro, 29/12/2026):** primero revisá los lineamientos (este archivo, `docs/` y el eje central de los miembros) y resolvela con ellos. Recién si la duda sigue, preguntale. No le preguntes lo que los lineamientos ya responden.
