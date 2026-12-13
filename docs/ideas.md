# Ideas para próximas versiones

Lista viva. Isidoro tira las ideas de a una y Claude las organiza acá, para decidir en cada versión cuáles se implementan. **Todo lo de este documento es idea o propuesta: nada está decidido** hasta que Isidoro lo confirme (las decisiones van en [decisiones.md](decisiones.md)).

Cómo se anota cada idea: **Qué es**, **Por qué**, **Cómo encaja** (con la arquitectura aprobada), **Costo o riesgo** y **Estado** (`idea`, `evaluada`, `elegida para vX`, `descartada`).

## Índice

| # | Idea | Fecha | Estado |
|---|---|---|---|
| 1 | [Versión para la tele (Android TV)](#1-versión-para-la-tele-android-tv) | 13/12/2026 | idea |
| 2 | [Onboarding guiado por un miembro del equipo](#2-onboarding-guiado-por-un-miembro-del-equipo) | 13/12/2026 | idea |

## 1. Versión para la tele (Android TV)

- **Qué es:** un modo "control de misión" para mirar desde el sillón cómo va la empresa: mapa orbital, telemetría en vivo y cuentas regresivas con Δt. En la tele se decide con opciones y el control remoto, y se conversa por voz (escribir con el control no funciona).
- **Por qué:** refuerza la sensación "estoy en la Tierra atendiendo mi empresa en el espacio", con el celular como lugar donde se juega y la tele como segunda pantalla.
- **Cómo encaja:** la PWA solo lee Firestore en vivo y las acciones son comandos a `comando` ([arquitectura.md](arquitectura.md)), así que la tele sería otra vista (por ejemplo una ruta `/tv` de solo lectura) sin backend nuevo. Estética de la consola de misión ([ui.md](ui.md)).
- **Camino propuesto:** primero enviar al televisor con Chromecast una pantalla de solo mirar, con el celular como control remoto. Si gusta, recién entonces una app de Android TV (por ejemplo un WebView mínimo que abra la ruta de la tele, instalado por sideload).
- **Para resolver si se hace la app:** el login con Google en una tele es incómodo; una opción es emparejar con un código que la tele muestra y se confirma desde el celular ya logueado.
- **Costo o riesgo:** tele compartida (privacidad), sin notificaciones como en el celular, la PWA no se instala nativa en Android TV y la tienda es chica. En una pantalla siempre prendida hay que evitar el burn-in. Precaución desde ya: mantener motor y datos separados de la interfaz.
- **Estado:** idea, no para el MVP. (Antes figuraba en [preguntas-abiertas.md](preguntas-abiertas.md); se movió acá.)

## 2. Onboarding guiado por un miembro del equipo

- **Qué es:** que la inducción (publicar el aviso del primer piloto, ver candidatos, etc.) no sea un mensaje fijo en la pantalla de entrada, sino una conversación que lleva adelante alguien del equipo, por ejemplo la jefa de RRHH. En vez de un cartel forzado, te llega un mensaje suyo (con push si no estás en la app) diciendo que hay que contratar un piloto, o lo que toque.
- **Por qué:** es coherente con el juego: todo pasa conversando con tu gente, y los agentes te buscan a vos. El onboarding deja de ser un tutorial aparte y se vuelve la primera conversación del juego.
- **Cómo encaja:** el guion de la inducción ya existe como máquina de estados en el módulo `induccion` ([arquitectura-backend.md](arquitectura-backend.md), plan 8.1) y la jefa de RRHH ya se presenta en la primera sesión ([decisiones.md](decisiones.md)). La idea cambia el canal: los pasos de la inducción salen como mensajes de ese agente en su canal, y el aviso push (sección 10 del backend) los entrega con link directo a ese canal. No toca el motor: la inducción sigue siendo un guion determinístico; el agente solo le pone la voz.
- **A resolver:** (1) durante la primera sesión el jugador está dentro de la app, así que el push solo tiene sentido si se va; adentro alcanza con el mensaje en el canal y un indicador. (2) La política de avisos (tope diario de 4, horario de silencio) tiene que dejar pasar los de la inducción. (3) Cuánto texto lo escribe la IA y cuánto sale de plantilla, para no gastar IA en lo que se repite. (4) Que se pueda avanzar sin leer todo, para que no se sienta lento en 15–20 minutos.
- **Costo o riesgo:** bajo a medio; toca la primera experiencia, que es lo que más pesa en la retención, así que conviene probarlo con jugadores antes de fijarlo.
- **Estado:** idea.
