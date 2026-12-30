# Arquitectura

> **Estado: aprobada por Isidoro el 04/12/2026** (las ocho decisiones de la sección 13 y las siete de la sección 16 de [arquitectura-backend.md](arquitectura-backend.md)). Las restricciones de la sección 1 también son suyas. El plan para construirlo con la software factory está en [plan-de-implementacion.md](plan-de-implementacion.md).

## 1. Restricciones (decididas por Isidoro, 03/12/2026)

- Repositorio en **GitHub** (`isidoromendez/juego-empresa-espacial`).
- Deploy en **Firebase**: la **PWA** en Firebase Hosting y, si hace falta, **Cloud Functions**.
- Se construye con la **software factory**: chat → rama → pull request → preview → merge → producción.
- Proyecto de Firebase: **`light-delay`** (creado el 03/12/2026, número 562742731162, plan Spark, sin Google Analytics). La PWA va a quedar en `light-delay.web.app`.

## 2. Resumen

Una **PWA** (React + Vite) muestra el mundo y escucha Firestore en tiempo real. Todo lo que **cambia** el juego pasa por **Cloud Functions**: ahí corre el **motor** (reglas, tiempo, plata, viajes, demora de señal) y ahí se llama a la **IA** (Gemini) solo para redactar lo que el jugador va a leer. Un trabajo programado cada 10 minutos hace avanzar los mundos aunque nadie tenga la app abierta y manda las notificaciones push. El detalle del backend (módulos, servicios, transacciones, colas) está en [arquitectura-backend.md](arquitectura-backend.md) y los diagramas C4 (contexto, contenedores, componentes, dinámico y despliegue), en [c4.md](c4.md). Los datos están organizados por **mundo** desde el primer día.

```mermaid
flowchart LR
  subgraph Celular["Celular del jugador"]
    PWA["PWA (React + Vite)<br/>service worker + caché"]
  end
  subgraph Firebase["Firebase · proyecto light-delay"]
    H["Hosting<br/>light-delay.web.app"]
    A["Authentication<br/>(Google)"]
    FS[("Firestore<br/>mundos/…")]
    subgraph CF["Cloud Functions (Node 22)"]
      API["comando<br/>(API: enviarMensaje, decidir, …)"]
      SCH["motorProgramado<br/>(cada 10 min)"]
      Q["Colas (Cloud Tasks)<br/>colaMotor · colaIA"]
      M["Motor<br/>(packages/motor)"]
      IA["IA<br/>(Genkit)"]
    end
    FCM["Cloud Messaging<br/>(push)"]
    SM["Secret Manager<br/>clave de Gemini"]
  end
  G["API de Gemini"]
  GH["GitHub Actions"]

  PWA -- "carga" --> H
  PWA -- "login" --> A
  PWA -- "lee en vivo<br/>(solo lectura)" --> FS
  PWA -- "acciones" --> API
  API --> M
  SCH --> Q
  Q --> M
  Q --> IA
  M --> FS
  IA --> G
  SM -.-> IA
  M -- "avisos urgentes" --> FCM
  FCM --> PWA
  GH -- "preview / deploy" --> H
  GH -- "deploy" --> CF
```

## 3. Principios

1. **La IA propone, el motor dispone.** La IA escribe textos y puede *proponer* acciones (aceptar un pedido, pedir un aumento, ofrecer un descuento). El motor las valida contra reglas y límites y recién ahí cambian el mundo. Así nadie rompe la economía escribiéndole al capitán "dame un millón de créditos".
2. **Servidor autoritativo.** La PWA solo lee. Plata, contrataciones, viajes y relaciones se escriben desde Cloud Functions. Esto hace posible el límite del plan gratis, protege lo oculto y deja listo el multijugador.
3. **Si no se lee, no se gasta IA** (decidido el 30/11). Los mensajes que nacen de un evento se guardan como **borrador estructurado** y se redactan con IA recién cuando el jugador abre el canal. El push usa texto de plantilla.
4. **Lo oculto se guarda aparte.** Personalidad, defectos ocultos y el estado de la relación (confianza, lealtad, roces) viven en documentos que la PWA **no puede leer**. Así se cumple "el estado de la gente no se muestra con números" (decidido el 03/12) también para quien mire el tráfico de red.
5. **Motor puro y determinístico.** El motor es TypeScript sin Firebase: entra un estado y un instante, sale un estado nuevo y una lista de eventos. Usa un generador de azar con semilla por mundo. Se prueba con tests rápidos y cualquier situación se puede reproducir.
6. **Todo por mundo.** Cada dato cuelga de `mundos/{mundoId}`. En el MVP cada jugador tiene su mundo; en la segunda etapa varios jugadores comparten uno.
7. **Simple primero.** Nada de servidores propios, colas ni bases extra mientras Firebase alcance.

## 4. Componentes

### 4.1 PWA (`apps/pwa`)

- **React 19 + Vite + TypeScript**, `vite-plugin-pwa` (Workbox) para instalación y caché, React Router para las pestañas.
- **Pestañas** (decididas el 03/12): Hoy · Canales · Operaciones · Equipo. Rutas: `/hoy`, `/canales`, `/canales/:id`, `/operaciones`, `/operaciones/:trabajoId`, `/activos/:matricula`, `/equipo`, `/equipo/:personaId` (legajo), `/empresa`.
- **Estilo "consola de misión"** (maquetas V4): CSS propio con variables (negro, blanco, grises y un acento ámbar), sin librería de componentes. Títulos en letra condensada, números en monoespaciada. Trayectorias y mapa en **SVG**.
- **Firestore en vivo**: escucha en tiempo real con caché local persistente, así la app abre al instante con lo último que vio.
- **Acciones**: siempre por funciones llamables (sección 9). Sin red, la app se puede mirar pero no actuar.
- **Reloj**: la PWA corrige su hora con la del servidor (la recibe al abrir sesión) para que las cuentas regresivas T−MM:SS sean exactas. Calcula en vivo Δt, "llega en…" y "RESP. MÍN." con el mismo código del motor.
- **Módulos de Operaciones**: un registro de componentes por id del catálogo (`trayectoria`, `mapa-orbital`, `telemetria`, `linea-de-tiempo`, …). La plantilla del rubro dice cuáles se muestran (ver [modulos.md](modulos.md)). En el MVP solo se construyen los de logística.
- **Push**: un único service worker (Workbox + Firebase Messaging). En iPhone el push solo funciona con la PWA instalada en la pantalla de inicio (iOS 16.4 o más); la app lo explica al instalar.
- **Textos** de la interfaz en castellano, juntos en un archivo para poder traducir después.

### 4.2 Motor (`packages/motor`)

Librería pura, compartida por las funciones y la PWA.

- **Tiempo**: `fechaJuego(t) = t + 44 años`. Como 44 es múltiplo de 4, los 29 de febrero coinciden hasta 2100 (año real 2056).
- **Efemérides**: [`astronomy-engine`](https://github.com/cosinekitty/astronomy) (MIT, sin servicios externos) calcula dónde están la Luna y los planetas en la fecha del juego.
- **Posiciones y Δt**: cada persona y activo tiene una ubicación (superficie terrestre, LEO, en tránsito, órbita lunar, superficie lunar). `Δt = distancia / c`. Con la Luna da entre 1,2 y 1,36 s según el día.
- **Trayectorias**: viajes Tierra–Luna con TLI desde LEO, elipse de transferencia y LOI, apuntando a donde va a estar la Luna al llegar. El viaje guarda puntos de la trayectoria y sus tiempos; la PWA interpola la posición de la nave.
- **Agenda**: cada mundo tiene una cola de eventos futuros (llegada de una nave, sueldos del mes, avería, tormenta solar, vencimiento de una decisión). `avanzar(estado, hasta)` procesa en orden todo lo vencido y devuelve cambios, eventos nuevos, avisos push y borradores para redactar.
- **Economía**: caja, sueldos, alquileres, cobros, impuesto automático, rescate del banco o inversor (números del 03/12 en `packages/contenido`, fáciles de ajustar).
- **Estado liviano** (decidido el 03/12): el impuesto lo cobra el motor sin decisiones; el regulador (por ejemplo, el control de tráfico orbital) es una persona más que aparece por eventos: inspecciones, alertas de tormenta.
- **Personas**: rasgos de personalidad (números internos), defectos ocultos, relación con el dueño. Reglas para decidir solas cuando el dueño no contesta ("si no decidís, tu gente decide según su personalidad", 03/12).
- **Matrículas**: contador único por mundo (formato registro–tipo–número, ej. LN-CG-0204). Nunca las inventa la IA.
- **Azar**: generador con semilla por mundo y contador de eventos.

### 4.3 Cloud Functions (`functions`)

Node 22, TypeScript, Cloud Functions de 2.ª generación.

Cinco funciones (detalle en [arquitectura-backend.md](arquitectura-backend.md)):

- **`comando`** (llamable): la API del juego, sección 9. Valida login, dueño y cuota; avanza el mundo hasta ahora; ejecuta el comando con el motor; escribe todo en una transacción.
- **`motorProgramado`** (cada 10 minutos): busca mundos con `proximoEvento <= ahora` y encola su avance. Así la nave llega, el capitán "escribe" y el push sale aunque la app esté cerrada.
- **`colaMotor`** y **`colaIA`** (colas de Cloud Tasks): avanzan un mundo o ejecutan un trabajo de IA, con reintentos y caudal limitado.
- **`despacharSalida`** (disparador de Firestore): toma lo que el motor dejó en la bandeja de salida y manda el push (con tope por día y horario de silencio, "pocas notificaciones que valgan la pena") o encola el trabajo de IA.

### 4.4 Firestore

Modelo en la sección 6. Índices en `firestore.indexes.json` y reglas en `firestore.rules`, versionados en el repo y desplegados por CI.

### 4.5 Contenido (`packages/contenido`)

Datos hechos a mano y versionados: plantilla de logística, catálogo de módulos, lugares (Estación Kármán, Base Shackleton…), modelos de naves, números de la economía, textos de push, listas de nombres. Validados con esquemas al compilar.

### 4.6 Modelo compartido (`packages/modelo`)

Tipos de TypeScript y esquemas **zod** de todo lo que se guarda en Firestore y viaja por la API. Los usan la PWA, las funciones y los tests. Un solo lugar para cambiar la forma de los datos.

## 5. Cómo avanza el mundo

```mermaid
sequenceDiagram
  participant J as Jugador (PWA)
  participant F as Funciones
  participant M as Motor
  participant DB as Firestore
  participant P as FCM

  Note over F: cada 10 min
  F->>DB: mundos con proximoEvento ≤ ahora
  F->>M: avanzar(estado, ahora)
  M-->>F: cambios + eventos nuevos + avisos + borradores
  F->>DB: transacción (estado, agenda, mensajes "por redactar")
  F->>P: push con texto de plantilla
  P-->>J: "CH PUENTE LN-CG-0204: el capitán reporta una avería"
  J->>F: abrirSesion()
  F->>M: avanzar hasta ahora (por si quedó algo)
  F-->>J: hora del servidor
```

- **Al abrir la app** y antes de **cada acción**, la función avanza el mundo hasta el instante actual.
- **En segundo plano**, `motorProgramado` cada 10 minutos. Diez minutos de margen no se notan en viajes de días, y las cuentas regresivas no dependen de este trabajo: salen de los horarios guardados.
- **Ausencias largas**: si pasaron semanas, el motor procesa por tandas y resume la rutina ("se hicieron 6 envíos de rutina") en lugar de generar un evento por cosa.
- **Ausencia sin castigo fuerte** (decidido el 29/11): las decisiones vencidas se resuelven con la opción que elegiría esa persona según su personalidad, con una pérdida chica de eficiencia por "dueño ausente".
- **Concurrencia**: el estado del motor de cada mundo vive en un solo documento, el **núcleo**, con `avanzadoHasta` y una versión. Avanzar es una transacción sobre ese documento: si dos procesos chocan, Firestore reintenta uno.
- **Primera sesión** (15–20 min, decidida el 03/12): el mundo arranca en fase `induccion`, con duraciones comprimidas solo para ese guion (contratar al piloto lleva minutos, no días). Cuando la nave sale, pasa a tiempo real y el viaje dura lo que tiene que durar.

## 6. Modelo de datos (Firestore)

```
usuarios/{uid}                      nombre, zona horaria, plan, mundos, preferencias de push
  dispositivos/{id}                 token FCM, plataforma, último uso
  usoIA/{aaaa-mm-dd}                llamadas y tokens del día                    [solo servidor]

mundos/{mundoId}                    tipo (individual | compartido), miembros, fase, proximoEvento,
                                    último acceso (para hibernar)
  nucleo/actual                     estado completo del motor: reloj, azar, contadores, agenda,
                                    caja, personas con lo oculto, activos, trabajos   [solo servidor]
  nucleo/{aaaa-mm-dd}               foto diaria del núcleo (30 días)              [solo servidor]
  comandos/{idempotencia}           registro de comandos y su resultado           [solo servidor]
  salida/{id}                       bandeja de salida: push y trabajos de IA      [solo servidor]
  lugares/{lugarId}                 estaciones, bases, órbitas
  mercado/{id}                      precios del propelente, fletes, alquileres
  personas/{personaId}              ficha pública: nombre, puesto, empresa, ubicación (para Δt)
  personasPrivado/{personaId}/
    memorias/{empresaId}            resumen + hechos recordados                   [solo servidor]
  empresas/{empresaId}              nombre, rubro, plantilla, duenoUid (null = simulada), reputación
    privado/finanzas                caja, gasto mensual, metas, deudas            [dueño]
    canales/{canalId}               tipo (persona | puente | telemetria | alertas | cliente),
                                    participantes, último mensaje, no leídos       [dueño]
      mensajes/{msgId}              autor, texto, tx, dtIda, visibleDesde,
                                    estado (por-redactar | redactado), borrador    [dueño, desde visibleDesde]
    decisiones/{id}                 quién, qué pasa, opciones con costo y riesgo,
                                    plazo, opción por defecto, estado              [dueño]
    partes/{id}                     parte de la mano derecha                      [dueño]
    trabajos/{id}                   datos genéricos (cliente, estado, plazo, cobro,
                                    costo, margen) + módulo (viaje: trayectoria)  [dueño]
    activos/{id}                    nave: matrícula, modelo, estado, ubicación,
                                    trayectoria, carga, contrato                   [dueño]
    legajos/{personaId}             puesto, sueldo, antigüedad, último contacto   [dueño]
      notas/{id}                    notas fechadas del dueño                      [dueño escribe]
    avisos/{id}                     avisos de RRHH publicados                     [dueño]
    candidaturas/{id}               candidatos y su informe                       [dueño]
    bitacora/{id}                   hechos (línea de tiempo, insumo de la memoria) [dueño]
```

- **Núcleo y proyecciones**: la fuente de verdad del motor es `nucleo/actual` (incluye la personalidad, los defectos ocultos y la relación de cada persona). Casi todo lo demás son **proyecciones** que el backend regenera en la misma transacción para que la PWA las lea; mensajes, bitácora, movimientos y memoria son colecciones de solo agregar. Ver [arquitectura-backend.md](arquitectura-backend.md), sección 4.
- **Empresas simuladas** (decidido el 30/11): las livianas son solo el documento de empresa con datos y reglas. Las "con cara" suman una persona en `personas` cuando te contactan.
- **Mensajes con demora**: cada mensaje guarda cuándo salió (`tx`), el Δt de ese momento y desde cuándo se puede ver (`visibleDesde`). RX y ACK se calculan con eso. La regla de seguridad impide leer un mensaje antes de que "llegue".
- **Relación y memoria por empresa**: en el multijugador, una misma persona puede tratar con dos dueños y recordar distinto a cada uno.

## 7. IA

- **Dónde corre**: en Cloud Functions, en una cola de Cloud Tasks (`colaIA`), con **Genkit** y la **API de Gemini**. La clave va en Secret Manager. La PWA nunca llama a la IA directamente.
- **Modelos por tipo de tarea**, configurables sin tocar código (documento `config/ia`, solo servidor). A diciembre de 2026:
  - Redacciones cortas (mensajes por evento, parte del día, informes de RRHH): `gemini-3.1-flash-lite`.
  - Conversaciones en vivo con el jugador y generación de plantillas o del ecosistema: `gemini-3.5-flash`.
- **Prompts** en archivos `.prompt` (Dotprompt) dentro del repo: se revisan en los pull requests como cualquier código.
- **Salida estructurada**: cada llamada devuelve JSON validado con zod. Para un agente: `texto`, `acciones` propuestas (de una lista cerrada según el contexto), `recuerdos` nuevos y un ajuste chico de la relación. El motor decide qué se aplica.
- **Contexto de cada agente**: ficha, personalidad y relación **en palabras** (no números: "desconfía de vos desde que le negaste el franco"), resumen de memoria, últimos mensajes del canal, hechos del mundo que le tocan y su margen de autoridad.
- **Memoria**: el motor anota hechos con fecha (gratis). La IA actualiza el resumen solo después de una conversación que el jugador leyó.
- **Redacción diferida**: el evento crea el mensaje en estado `por-redactar` con un borrador (quién, qué pasó, qué pide, datos). Al abrir el canal, la función lo redacta. Mientras tanto la consola muestra "RX · DECODIFICANDO", que tapa la espera de la IA con algo del mundo.
- **Entrevistas de RRHH** (decidido el 30/11): el motor arma los perfiles base de los candidatos; la IA escribe el informe cuando el jugador lo abre. La charla completa se genera solo si la pide.
- **Plantillas y ecosistema** (decidido el 30/11 y el 03/12): la IA elige módulos de un catálogo cerrado y le pone nombre y cara a las empresas simuladas; los números (precios, confiabilidad) los pone el motor para que la economía quede balanceada.
- **Cuota**: contador por usuario y día. Si se pasa del límite del plan gratis, los agentes contestan con plantillas del motor ("Recibido. Te escribo cuando tenga novedades.") y el juego sigue.
- **Si la IA falla**: mensaje de plantilla y reintento más tarde. El juego nunca se traba por la IA.
- **Medición**: cada llamada registra modelo, tokens y tipo de tarea. Con eso se responde la pregunta abierta de ajustar el reparto motor vs. IA "según el costo real".
- **Datos**: durante el desarrollo, plan gratis de Gemini, donde Google usa el contenido para mejorar sus productos (no meter datos sensibles). Antes de abrir a jugadores, plan pago (prepago en AI Studio), donde no lo usa.

## 8. Seguridad

- **Authentication** con Google en el MVP.
- **App Check** (reCAPTCHA Enterprise para web) en las funciones y en Firestore, para que solo la PWA real pueda usar la API.
- **Reglas de Firestore**: la PWA solo **lee**, salvo las notas del legajo, los tokens de push y sus preferencias. Todo lo demás lo escriben las funciones (que pasan por encima de las reglas con el Admin SDK).
  - `nucleo`, `comandos`, `salida` y `personasPrivado` no se leen ni se escriben desde la app.
  - Lo de cada empresa lo lee solo su dueño.
  - Los mensajes se leen solo desde `visibleDesde`.
  - Atención: en las reglas, si **cualquier** regla permite algo, queda permitido. No usar comodines recursivos (`{doc=**}`) que abran sin querer `mensajes` o `personasPrivado`.
- **Entradas del jugador**: largo máximo, filtros de seguridad de Gemini y, sobre todo, el principio 1: la IA no puede cambiar el mundo sin el motor.

## 9. API del juego (comandos de la función `comando`)

| Comando | Qué hace |
|---|---|
| `crearPartida` | Crea el mundo, la empresa, la plantilla y el ecosistema; arranca la inducción |
| `abrirSesion` | Avanza el mundo, devuelve la hora del servidor y prepara el parte si hay novedades |
| `enviarMensaje` | Manda un mensaje por un canal; programa y redacta la respuesta con su demora |
| `leerCanal` | Marca leído y redacta los mensajes `por-redactar` |
| `decidir` | Elige una opción de una decisión (si el jugador contesta con texto libre, va por el canal y la IA propone la opción) |
| `publicarAviso` | RRHH publica un aviso; el motor programa candidaturas |
| `pedirInforme` / `pedirCharla` | Pide el informe de RRHH de un candidato, o la charla completa de la entrevista |
| `contratar` / `despedir` | Cambios de equipo, con sus efectos en la caja y en los demás |
| `aceptarTrabajo` / `asignarTrabajo` | Toma un pedido y le asigna nave y gente |
| `pedirResumen` | Resume una conversación entre agentes |

Los comandos que necesitan IA dejan un trabajo en la cola `colaIA`; el texto aparece en la PWA por el listener de Firestore cuando está listo.

## 10. Entornos, CI/CD y software factory

Mismo esquema que ya usa `lista-compras`, ampliado para funciones:

- **Pull request** (`ci.yml`): instalar, chequeo de tipos, lint, tests del motor y del modelo, tests de reglas y funciones con el **Emulator Suite**, build de la PWA, y **preview de Hosting** por 7 días con el link comentado en el PR.
- **Merge a `main`** (`deploy.yml`): mismas pruebas y `firebase deploy` de Hosting, funciones, reglas e índices.
- **IA en los tests**: un modelo falso, determinístico, para que CI no gaste cuota ni dependa de la red. Aparte, un set chico de conversaciones de prueba para revisar tono y JSON válido con el modelo real (a mano o nocturno).
- **Limitación de los previews**: el preview es solo la PWA; habla con las funciones que están en producción. Por eso los cambios de API tienen que ser compatibles hacia atrás (agregar antes que romper), y si un cambio toca backend y frontend, primero se mergea el backend.
- **Un solo proyecto** (`light-delay`) mientras no haya jugadores reales; los datos son de prueba y se pueden borrar. Antes de abrir el juego, se suma un proyecto de staging.
- **Secretos**: en GitHub, `FIREBASE_SERVICE_ACCOUNT_LIGHT_DELAY` (cuenta `github-deploy`; hoy solo con permisos de Hosting, a ampliar con Functions, reglas y Secret Manager); en Secret Manager, `GEMINI_API_KEY`.
- **Repo preparado para la factory**: `CLAUDE.md` con comandos y convenciones, plantilla de PR (qué cambia, cómo probarlo, si toca una decisión o una propuesta), `main` protegida con CI en verde.

### Estructura del repo

```
apps/pwa/                 PWA (React + Vite)
functions/                Cloud Functions (API, motor programado, push, IA)
  src/ia/prompts/         prompts .prompt
packages/motor/           simulación pura y determinística
packages/modelo/          tipos y esquemas zod compartidos
packages/contenido/       plantillas, catálogo, lugares, naves, números de la economía
tests/reglas/             tests de reglas de Firestore con el emulador
docs/                     diseño (lo que ya existe) + esta arquitectura
firebase.json  .firebaserc  firestore.rules  firestore.indexes.json
.github/workflows/        ci.yml, deploy.yml
```

Monorepo con *npm workspaces*, Node 22 (igual que la factory actual).

## 11. Costos estimados

Requiere el **plan Blaze** (Cloud Functions, Secret Manager y Cloud Scheduler no existen en Spark). Blaze mantiene las cuotas sin costo.

### Por cantidad de jugadores activos por día (USD por mes)

| Jugadores activos por día | Firebase y Google Cloud | IA (Gemini) |
|---|---|---|
| 10 | ~0,10 | 4–14 |
| 100 | ~3–4 | 35–140 |
| 1.000 | ~80–100 | 350–1.400 |
| 10.000 | ~550–1.100 | 3.500–14.000 |

- **Hasta unos 55 jugadores activos por día, Firebase cuesta USD 0**: ahí se terminan las cuotas gratis de Firestore (50.000 lecturas y 20.000 escrituras por día) y de CPU de las funciones.
- **Por encima, cada jugador activo suma ~USD 0,05 a 0,12 por mes** de Firebase, contra USD 0,35 a 1,40 de IA. La infraestructura es entre el 5 y el 15 % del costo; la IA es el resto.
- El rango de Firebase va de "cada pedido a una función se cobra aparte" (pesimista) a "los pedidos que se superponen en una instancia se cobran una vez" (concurrencia 80, más cerca de la realidad con tráfico).

**Desglose a 1.000 jugadores activos por día** (escenario pesimista): CPU de funciones ~64 (casi todo es `colaIA` esperando a Gemini), Firestore ~23 (escrituras 9, lecturas 8, salida de datos 3, almacenamiento 2), App Check 8, Hosting 1, el resto centavos.

**Supuestos por jugador activo y por día:** 3 sesiones, 25 comandos, 12 trabajos de IA, 2 mundos sin hibernar por cada jugador activo con 10 avances programados cada uno, 3 push. Da unas 900 lecturas (la mitad son los listeners de la PWA), 360 escrituras y ~95 segundos de funciones (1 vCPU, 512 MiB). Precios publicados en diciembre de 2026 para `us-central1`: Firestore USD 0,03 / 0,09 / 0,01 por 100.000 lecturas / escrituras / borrados y 0,15 por GiB; funciones USD 0,000024 por vCPU-segundo y 0,0000025 por GiB-segundo; Cloud Tasks USD 0,40 por millón de operaciones; reCAPTCHA gratis hasta 10.000 evaluaciones por mes, USD 8 hasta 100.000 y USD 0,001 cada una después. IA: un parte, dos mensajes por evento, seis turnos de conversación y algún informe (~31.000 tokens de entrada y 2.300 de salida); Flash-Lite USD 0,25 / 1,50 y Flash USD 1,50 / 9,00 por millón de tokens.

### Costo fijo del segundo plano (medido el 30/12/2026, agregado al informe)

El informe anterior suponía `motorProgramado` cada 10 minutos y 10 avances por mundo. Hoy corre **cada minuto** (1.440 veces por día) y completa la agenda de los mundos quietos **una vez por hora**. Es un costo fijo que no depende de los jugadores:

- **Lecturas de Firestore, medido en la consola:** con el juego en reposo son ~240 por hora (4 por minuto: las consultas de eventos vencidos y sin enrutar), unas 5.800 por día, el 12 % de la cuota gratis de 50.000. El barrido por hora suma 1 lectura por mundo por hora (100 mundos = 2.400 por día).
- **Funciones:** 1.440 invocaciones por día (43.200 por mes, contra 2 millones gratis). Con ~1 s y 512 MiB por corrida son ~22.000 GiB-s y ~43.000 vCPU-s por mes, contra 360.000 y 180.000 gratis.
- **Cloud Scheduler:** 2 trabajos (`motorProgramado`, `limpiezaProgramada`) contra 3 gratis por cuenta de facturación; el tercero se comparte con los otros proyectos de Isidoro. Cada trabajo de más cuesta USD 0,10 por mes.
- **Picos:** el 30/12 se midieron ~66.000 lecturas por franja de 2 horas mientras el despertador trabado se reintentaba cada minuto (arreglado en los PR 273 a 276) y se probaba desde el panel de administración; el día sumó 382.000 lecturas, unos USD 0,10 sobre la cuota. Con el reposo normal y el juego usado, la cuota diaria alcanza.
- **Conclusión:** el segundo plano por minuto no sale de la cuota gratis mientras haya pocas decenas de mundos activos; en el peor caso medido, el exceso fue de centavos. Con muchos mundos, el costo por jugador de la tabla de arriba sigue siendo el que manda, con 10 avances programados por mundo reemplazados por lo que cada mundo realmente tenga vencido.

### Palancas y trampas

- **TTL de App Check:** con el valor por defecto (1 hora), a 10.000 jugadores activos reCAPTCHA cuesta ~USD 800 por mes; con 72 horas, ~USD 108. Configurarlo en 72 h desde el principio.
- **`colaIA` con concurrencia alta:** la CPU que se paga es sobre todo espera de Gemini; si los pedidos comparten instancia, se paga una vez.
- **Listeners angostos y caché persistente en la PWA:** son la mitad de las lecturas de Firestore.
- **Cuotas por cuenta de facturación:** las gratis de Cloud Run, Cloud Tasks, Cloud Scheduler (3 trabajos), Cloud Build (2.500 minutos) y reCAPTCHA (10.000 por organización) se comparten con los otros proyectos de Isidoro.
- **Deploys de la factory:** cada deploy de funciones construye imágenes en Cloud Build; desplegar funciones solo cuando cambian `functions/` o `packages/`, y política de limpieza en Artifact Registry.
- **Fotos del núcleo:** son lo que más ocupa por mundo (~1,5 MB con 30 días); si el almacenamiento pesa, bajar a 7 días.
- **IA durante el desarrollo:** USD 0 con el plan gratis de Gemini.

**Protecciones**: alerta de presupuesto en Google Cloud y tope de gasto en las funciones; cuota de IA por jugador; modelo barato por defecto.

## 12. Riesgos

| Riesgo | Qué hacemos |
|---|---|
| El costo de IA se dispara | Cuota por jugador, Flash-Lite por defecto, medición por llamada, alertas |
| La IA tarda 1–4 s | Se vuelve parte del mundo ("RX · DECODIFICANDO", "ESPERANDO") |
| Push en iPhone | Solo con la PWA instalada (iOS 16.4+); la app guía la instalación |
| Arranque en frío de las funciones | Aceptable en el MVP; si molesta, una instancia mínima en `enviarMensaje` |
| Mundos que pasan semanas sin jugador | Avance por tandas y rutina resumida |
| Cambian los nombres de los modelos | Modelo por configuración, no en el código |
| Preview con backend viejo | Cambios compatibles hacia atrás; staging antes de abrir el juego |

## 13. Decisiones (aprobadas el 04/12/2026)

1. **Motor e IA en Cloud Functions** (servidor autoritativo), con Genkit y la API de Gemini. Reemplaza la propuesta anterior de llamar a Gemini desde la PWA con Firebase AI Logic: con la IA en el cliente no se pueden proteger lo oculto, la economía ni el límite del plan gratis.
2. **Plan Blaze** en `light-delay` con alerta de presupuesto. **Hecho el 04/12/2026:** alerta de USD 20 al mes, con avisos a USD 10, 18 y 20 (es una alerta, no un tope).
3. **Región `us-central1`** para Firestore y funciones. La demora de señal del juego tapa la latencia, es la región más barata y la que recibe primero las novedades. La alternativa es `southamerica-east1` (São Paulo), más cerca de Argentina. **La ubicación de Firestore no se puede cambiar después.** Elegida: `us-central1`.
4. **PWA en React + Vite + TypeScript**, sin Expo (el juego es solo web instalable).
5. **Login con Google** en el MVP.
6. **Un solo proyecto Firebase** hasta tener jugadores reales; después, staging.
7. **Modelos**: Flash-Lite para redacciones cortas y Flash para conversaciones; plan gratis de Gemini mientras se desarrolla.
8. **Castellano primero**, con los textos centralizados para traducir.

## 14. Fuera del MVP

Multijugador (el modelo de datos ya lo contempla), suscripción y pagos (el campo `plan` y la cuota ya existen), Marte y el resto del sistema solar, las otras plantillas jugables, staging, analítica de producto.
