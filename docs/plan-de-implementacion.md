# Plan de implementación (propuesta)

> **Estado: propuesta.** Depende de que se apruebe [arquitectura.md](arquitectura.md). Está pensado para la software factory: cada ítem es **un pull request** con su preview, chico y que se pueda probar en el celular.

## Cómo se trabaja

- Una rama y un PR por ítem. El PR dice qué cambia, cómo probarlo en el preview y si toca algo decidido o algo en propuesta.
- CI en verde antes de mergear. El motor se escribe con tests desde el primer día.
- Lo que el jugador ve se prueba en el preview desde el celular.
- Si un PR toca funciones y PWA a la vez, primero va el backend (los previews usan las funciones de `main`).
- Cuando un ítem obliga a decidir algo de diseño que no está en `docs/decisiones.md`, se pregunta a Isidoro y se anota en el PR como propuesta.

## Antes de empezar (Isidoro, una sola vez)

Lo hace Isidoro porque requiere su cuenta o un medio de pago:

1. Aprobar la arquitectura (mergear el PR que la agrega).
2. Pasar `light-delay` al **plan Blaze** y crear una **alerta de presupuesto** (por ejemplo, USD 10 por mes).
3. Crear Firestore en la región que se apruebe.
4. Crear una **clave de la API de Gemini** en AI Studio y guardarla en Secret Manager como `GEMINI_API_KEY`.
5. Generar la cuenta de servicio para GitHub. **Hecho (12/12/2026)**: cuenta `github-deploy` creada en la consola de Google Cloud, con permisos de Hosting; queda como secreto `FIREBASE_SERVICE_ACCOUNT_LIGHT_DELAY` en el repo. Falta sumarle permisos de Functions, reglas y Secret Manager cuando haga falta (PR 0.5).
6. Habilitar en la consola: Authentication con Google, App Check (reCAPTCHA Enterprise) y Cloud Messaging (clave VAPID).

## Etapa 0 — Cimientos

| PR | Qué | Listo cuando |
|---|---|---|
| 0.1 | Monorepo (npm workspaces, Node 22, TypeScript estricto, lint, Vitest), `CLAUDE.md` con comandos, plantilla de PR | `npm test` y `npm run build` pasan en CI |
| 0.2 | PWA vacía con la consola: 4 pestañas, tipografías, colores, instalable, ícono | El preview se instala en el celular y muestra las 4 pestañas |
| 0.3 | `firebase.json`, Hosting, workflows `ci.yml` (preview) y `deploy.yml` (producción) | Cada PR comenta su link; `main` publica en `light-delay.web.app` |
| 0.4 | Login con Google y documento `usuarios/{uid}` | Entro, salgo y vuelvo a entrar desde el celular |
| 0.5 | Función `comando` con un comando de prueba, empaquetado con esbuild, Emulator Suite, App Check, test de dependencias entre capas | La PWA llama a `comando` en producción y en el emulador (hecho 12/12/2026) |


> **Pendiente:** el PR 0.5 ya desplegó funciones y reglas sin que se haya decidido cómo se publican versiones y cómo se vuelve atrás (ver [releases.md](releases.md), en propuesta). Los datos no se deshacen con un rollback de código.

## Etapa 1 — Motor puro

| PR | Qué | Listo cuando |
|---|---|---|
| 1.1 | Tiempo del juego (+44 años), azar con semilla | Tests de fechas, incluido 29 de febrero (hecho) |
| 1.2 | Efemérides y Δt por ubicación | Δt Tierra–Luna entre 1,2 y 1,36 s; tests contra valores de referencia (hecho) |
| 1.3 | Agenda de eventos y `avanzar(estado, hasta)` | Avanzar 3 días procesa los eventos en orden y es reproducible (hecho) |
| 1.4 | Economía: caja, sueldos, alquiler, cobros, impuesto, rescate | Con 150.000 de capital y ~45.000 de gasto mensual la caja dura ~3 meses (hecho) |
| 1.5 | Viaje Tierra–Luna: trayectoria TLI/LOI y tiempos | La trayectoria apunta a la Luna donde va a estar al llegar (hecho) |
| 1.6 | Personas: rasgos, defectos ocultos, relación, decisión por defecto según personalidad; matrículas | Tests de que la decisión por defecto cambia con la personalidad (hecho) |

## Etapa 2 — Mundo en Firestore

| PR | Qué | Listo cuando |
|---|---|---|
| 2.1 | Núcleo del mundo, `proyectar`, migraciones y unidad de trabajo (transacción con idempotencia); esquemas zod, reglas, índices, tests de reglas | Los tests prueban que la app no lee el núcleo, lo privado ni mensajes antes de tiempo, y que repetir un comando no lo duplica (hecho; las pruebas de reglas corren en la CI, con emulador) |
| 2.2 | `crearPartida` con contenido hecho a mano (sin IA todavía): lugares, empresas simuladas, nave alquilada | Se crea un mundo completo desde la PWA (hecho) |
| 2.3 | `abrirSesion`, `motorProgramado` + `colaMotor`, avance resumido e hibernación | Cierro la app, pasa un evento, vuelvo y está aplicado (hecho: `abrirSesion`, avance resumido, hibernación y `motorProgramado` cada 10 min, con tope de 50 mundos por pasada; (propuesta) `colaMotor` con Cloud Tasks queda para cuando una pasada no alcance) |
| 2.4 | Operaciones: vista general (mapa SVG Tierra–Luna, trabajos, caja, metas) | Veo mi nave y mi caja en vivo (hecho; trabajos y metas quedan con "ninguno todavía" hasta que existan) |
| 2.5 | Equipo y Legajo con notas fechadas del dueño | Escribo una nota y queda guardada (hecho) |

## Etapa 3 — Canales con demora de señal

| PR | Qué | Listo cuando |
|---|---|---|
| 3.1 | Lista de canales (lo urgente arriba), canal con TX / RX / ACK, "RESP. MÍN.", "ESPERANDO" | Le escribo a alguien en la Luna y veo la señal viajar (hecho) |
| 3.2 | `enviarMensaje` con respuestas de plantilla del motor (sin IA) | La respuesta aparece recién cuando "llega" (hecho) |
| 3.3 | Canales de nave: PUENTE, TELEMETRÍA y ALERTAS | La telemetría muestra datos con su Δt (hecho; Puente y Alertas quedan vacíos hasta que existan eventos) |

## Etapa 4 — IA

| PR | Qué | Listo cuando |
|---|---|---|
| 4.1 | Puerto `ModeloIA` con Genkit y modelo falso, cola `colaIA`, bandeja de salida y `despacharSalida`, `config/ia`, registro de uso | CI corre sin red; en producción se ve el uso por llamada (parcial: hecho el puerto `ModeloIA`, el modelo falso y el uso registrado por llamada; hecho el adaptador Genkit con Gemini (modelo `gemini-3.5-flash-lite`, (propuesta), clave en Secret Manager, con plantilla si falla); faltan `colaIA` y `despacharSalida`, que necesitan Cloud Tasks) |
| 4.2 | Agente que contesta con personalidad, relación en palabras y memoria | Dos agentes distintos contestan distinto a lo mismo (parcial: contexto por persona con rasgos, defectos y trato en palabras, probado con el modelo falso; hecho: memoria de la conversación (últimos 8 mensajes del canal) y prueba con Gemini; falta la memoria de largo plazo) |
| 4.3 | Acciones propuestas por la IA y validadas por el motor | Pedirle al capitán algo fuera de su autoridad no cambia la caja (hecho: el motor valida cada propuesta; sin autoridad no cambia la caja) |
| 4.4 | Redacción diferida ("RX · DECODIFICANDO") | Un evento sin abrir no gasta IA; al abrir el canal se redacta |
| 4.5 | Cuota diaria y respuestas de plantilla al superarla | Pasado el límite el juego sigue sin IA (hecho: 100 llamadas por jugador y por día, (propuesta); se devuelve el cupo si la llamada falla) |

## Etapa 5 — Contratación

| PR | Qué | Listo cuando |
|---|---|---|
| 5.1 | RRHH publica un aviso; el motor programa 3 candidaturas | Aparecen 3 candidatos con el tiempo (hecho: por ahora publica el dueño desde Equipo; la jefa de RRHH que lo haga por él llega con el 5.2) |
| 5.2 | Informe de RRHH por IA y charla completa a pedido | El informe insinúa el defecto oculto si RRHH es buena (hecho el informe: Marina Soler, jefa de RRHH, nota el defecto si su empatía y disciplina promedian 0,55 o más, y la IA lo redacta sin ver rasgos ni defectos; falta la charla completa a pedido) |
| 5.3 | Contratar y despedir, con efectos en la caja y en el equipo | El sueldo nuevo aparece en el gasto mensual (hecho: al contratar se descartan los otros candidatos del aviso; al despedir se paga un mes de indemnización, (propuesta)) |

## Etapa 6 — Trabajos y decisiones

| PR | Qué | Listo cuando |
|---|---|---|
| 6.1 | Pedidos de clientes simulados; aceptar y asignar nave y piloto | Acepto un envío a la Luna y la nave sale (hecho 13/12/2026) |
| 6.2 | Detalle de operación: trayectoria arriba, datos genéricos abajo | Veo la elipse, la cuenta regresiva y el margen (hecho 13/12/2026; sin elipse todavía, solo barra de progreso) |
| 6.3 | Eventos: avería, tormenta solar con aviso del control de tráfico orbital, cliente que pide hablar con el dueño | El capitán me escribe por iniciativa propia (hecho 13/12/2026; solo informan, sin decisión ni costo) |
| 6.4 | Decisiones con plazo, costo y riesgo; opción por defecto al vencer | Si no contesto, mi gente decide según su personalidad (hecho 13/12/2026) |
| 6.5 | Página de la nave: matrícula, telemetría, sistemas, mantenimiento, contrato | Toco la matrícula y explica qué significa (hecho 13/12/2026; sin telemetría ni sistemas propios todavía) |

## Etapa 7 — Hoy y push

| PR | Qué | Listo cuando |
|---|---|---|
| 7.1 | Hoy: parte de la mano derecha y decisiones por urgencia; hora Tierra / día de operación | Una sesión típica de 3–10 minutos se puede jugar entera desde Hoy (hecho 13/12/2026: parte, hora Tierra y decisiones por urgencia) |
| 7.2 | Push con FCM desde la bandeja de salida: política de avisos (tope, agrupado, silencio), tokens, guía de instalación en iPhone | Me llega el aviso de la avería con la app cerrada (servidor y PWA hechos 13/12/2026; clave pública de Web Push generada; 16/12/2026: cola de avisos con todo lo importante no visto, en una sola notificación agrupada, sin perder lo que cae en silencio o tope) |

## Etapa 8 — Primera sesión y pruebas del MVP

| PR | Qué | Listo cuando |
|---|---|---|
| 8.1 | Inducción de 15–20 minutos con tiempo comprimido | Describo la empresa, conozco a RRHH, elijo piloto, sale el primer envío y queda el gancho (parcial 13/12/2026: arranque sin piloto, candidatos en minutos, primer envío fácil y guía en Hoy; 13/12/2026 también la plantilla por IA, la presentación de Marina y el gancho: el piloto avisa que despegó) |
| 8.2 | Ecosistema con nombres y caras generados por IA (números del motor) | Cada mundo nuevo tiene empresas distintas y la economía cierra (hecho 13/12/2026; la IA pone nombres, el motor los números; falta tomar mundos viejos y las caras) |
| 8.3 | Prueba: la IA arma la plantilla de otro rubro del catálogo cerrado | La plantilla valida contra el esquema y se ve en Operaciones (hecho 13/12/2026: la plantilla se guarda al crear la empresa y se ve en Operaciones; las pantallas de cada módulo siguen pendientes) |
| 8.4 | Pulido: instalación, modo sin conexión, errores, tablero de costo de IA | Playtest de una semana con datos de costo real (parcial 13/12/2026: aviso sin conexión, lectura sin red con caché local y errores en castellano; tablero de costo de IA en `#diagnostico` (13/12/2026); falta la semana de playtest) |

## Después del MVP

Staging, suscripción y límite del plan gratis definitivos, multijugador en un mundo compartido, más plantillas jugables, Marte.
