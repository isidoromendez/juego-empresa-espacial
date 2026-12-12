# Releases y rollback (propuesta)

> **Estado: pendiente de encarar.** Lo pidió Isidoro el 12/12/2026: hay que ocuparse de cómo se publican versiones y cómo se vuelve atrás. Lo de abajo es el punto de partida; no está decidido. Se completa y se confirma **antes del primer despliegue de Cloud Functions** (PR 0.5 del [plan](plan-de-implementacion.md)).

## Cómo se publica hoy

- Cada PR genera un preview de Hosting (7 días) y comenta el link.
- Cada merge a `main` corre las pruebas y publica la PWA en `light-delay.web.app`. No hay etapas intermedias: alcanza mientras lo prueben Isidoro y dos o tres personas más.
- Las **reglas de Firestore** todavía **no** se despliegan solas: se publicaron a mano desde la consola. La cuenta `github-deploy` solo puede desplegar Hosting.

## Qué se puede deshacer y cómo

| Qué | Cómo se vuelve atrás | Notas |
|---|---|---|
| PWA (Hosting) | Rollback desde el historial de versiones de la consola (instantáneo, sin rebuild), o revertir el merge en GitHub y dejar que redespliegue | Cuidado con el service worker: los celulares con la versión nueva ya instalada se actualizan solos (`autoUpdate`) |
| Cloud Functions | Revertir el merge y redesplegar; las funciones no guardan versiones para volver con un clic | Pendiente definir si hace falta una verificación antes de publicar |
| Reglas de Firestore | Republicar la versión anterior (la consola guarda el historial de reglas) | Hoy se publican a mano; automatizarlo requiere permisos de reglas para la cuenta de deploy |
| **Datos** (Firestore) | **No se deshacen con un rollback de código** | Ver abajo |

## Lo delicado: el esquema de los datos

- Los cambios de estructura de documentos (núcleo del mundo, `usuarios`, etc.) tienen que ser **aditivos**: primero se agrega el campo nuevo y el código que lo lee y lo escribe, y recién en una versión posterior se retira lo viejo (patrón expandir y contraer).
- El núcleo ya prevé **migraciones** versionadas ([arquitectura-backend.md](arquitectura-backend.md)); cada migración debe poder correr con el código de la versión anterior todavía vivo.
- Antes de una migración grande, evaluar una copia de seguridad de Firestore (backups programados o recuperación a un punto en el tiempo). **Tiene costo y no está activada**: decidir cuándo se justifica.

## Para decidir antes de cerrar este documento

1. ¿Hace falta un entorno de prueba separado (otro proyecto Firebase) cuando haya jugadores reales? Hoy es uno solo, por decisión del 04/12.
2. ¿Cómo se publican las funciones: en cada merge, o con una confirmación manual?
3. Versionado: ¿etiquetas de Git por release (`v0.1.0`) para saber a qué commit volver?
4. Copias de seguridad de Firestore: cuándo activarlas y con qué retención.
5. Qué se prueba antes de publicar (los tests de reglas con el emulador van en el PR 2.1).
