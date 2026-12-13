# Ideas para próximas versiones

Lista viva. Isidoro tira las ideas de a una y Claude las organiza acá, para decidir en cada versión cuáles se implementan. **Todo lo de este documento es idea o propuesta: nada está decidido** hasta que Isidoro lo confirme (las decisiones van en [decisiones.md](decisiones.md)).

Cómo se anota cada idea: **Qué es**, **Por qué**, **Cómo encaja** (con la arquitectura aprobada), **Costo o riesgo** y **Estado** (`idea`, `evaluada`, `elegida para vX`, `descartada`).

## Índice

| # | Idea | Fecha | Estado |
|---|---|---|---|
| 1 | [Versión para la tele (Android TV)](#1-versión-para-la-tele-android-tv) | 13/12/2026 | idea |

## 1. Versión para la tele (Android TV)

- **Qué es:** un modo "control de misión" para mirar desde el sillón cómo va la empresa: mapa orbital, telemetría en vivo y cuentas regresivas con Δt. En la tele se decide con opciones y el control remoto, y se conversa por voz (escribir con el control no funciona).
- **Por qué:** refuerza la sensación "estoy en la Tierra atendiendo mi empresa en el espacio", con el celular como lugar donde se juega y la tele como segunda pantalla.
- **Cómo encaja:** la PWA solo lee Firestore en vivo y las acciones son comandos a `comando` ([arquitectura.md](arquitectura.md)), así que la tele sería otra vista (por ejemplo una ruta `/tv` de solo lectura) sin backend nuevo. Estética de la consola de misión ([ui.md](ui.md)).
- **Camino propuesto:** primero enviar al televisor con Chromecast una pantalla de solo mirar, con el celular como control remoto. Si gusta, recién entonces una app de Android TV (por ejemplo un WebView mínimo que abra la ruta de la tele, instalado por sideload).
- **Para resolver si se hace la app:** el login con Google en una tele es incómodo; una opción es emparejar con un código que la tele muestra y se confirma desde el celular ya logueado.
- **Costo o riesgo:** tele compartida (privacidad), sin notificaciones como en el celular, la PWA no se instala nativa en Android TV y la tienda es chica. En una pantalla siempre prendida hay que evitar el burn-in. Precaución desde ya: mantener motor y datos separados de la interfaz.
- **Estado:** idea, no para el MVP. (Antes figuraba en [preguntas-abiertas.md](preguntas-abiertas.md); se movió acá.)
