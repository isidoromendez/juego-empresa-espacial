# MVP y opciones técnicas

## Primer corte del MVP (decidido el 30/11/2026)

1. **Creás tu empresa de logística** con descripción libre, usando la plantilla hecha. Arrancás con el capital semilla.
2. **Mundo:** órbita terrestre y la Luna, con fecha real + 44 años y posiciones planetarias reales.
3. **Ecosistema:** 4 o 5 clientes (por ejemplo, una base minera lunar, una estación orbital, un astillero, una colonia científica), 2 o 3 proveedores (combustible, mantenimiento, naves usadas), un competidor de logística y un banco o inversor.
4. **Contratación:** ya tenés un agente de RRHH. Publicás un aviso, se postulan 3 candidatos, RRHH los entrevista y te pasa un informe. Vos decidís.
5. **Primer trabajo:** entra un pedido, el equipo lo resuelve y en algún momento alguien te escribe (un cliente que quiere negociar, el capitán con un problema).
6. **Pantallas:** Mensajes y Equipo completas; Tablero simple con naves, pedidos y plata.
7. **Notificaciones push** para lo urgente.
8. **Prueba extra:** que la IA arme la plantilla de otro rubro (sin jugarla todavía).

Fuera del primer corte: Marte, multijugador, monetización y el resto de las plantillas.

## Motor vs. IA (decidido como punto de partida)

- **Motor con reglas:** viajes, tiempos, demora de señal, precios, plata, pedidos de rutina, eventos y perfiles base de candidatos.
- **IA:** conversaciones con el jugador, mensajes de los agentes cuando pasa algo y entrevistas de RRHH resumidas.
- Regla de oro: **si el jugador no lo va a leer, no se gasta IA.**

## Modelo de lenguaje

Descartado: correr el modelo en el navegador (WebLLM). Pide equipos potentes y los modelos chicos son flojos para esto.

Para un MVP o demo alcanza con una API de **plan gratuito**:

- **Gemini con Firebase AI Logic**: encaja con el stack de siempre (Firebase), se llama desde la PWA sin backend propio y App Check protege la clave.
- Alternativas: **Groq** u **OpenRouter**, con modelos abiertos gratis y rápidos.
- Ojo: todos tienen **límites de uso**, y en los planes gratuitos el proveedor puede usar las conversaciones para mejorar sus modelos. No meter datos sensibles.

> **03/12/2026:** la arquitectura completa está en [arquitectura.md](arquitectura.md) (propuesta para aprobar). Propone llamar a Gemini desde Cloud Functions en lugar de hacerlo desde la PWA con Firebase AI Logic.

## Piezas técnicas a pensar (propuesta)

- **Mundo persistente en tiempo real:** el mundo tiene que avanzar aunque la app esté cerrada. Una opción es calcular el estado "al abrir" según el tiempo pasado, y usar Cloud Functions programadas solo para los eventos que generan notificaciones.
- **Datos:** Firestore para empresas, agentes, conversaciones y eventos, organizados por **mundo** desde el principio para habilitar el multijugador en una segunda etapa.
- **Notificaciones push:** Firebase Cloud Messaging en la PWA.
- **Demora de señal:** cada mensaje guarda cuándo se envió y cuándo "llega", según la posición de los dos agentes.
- **Plantillas de rubro:** un esquema (personas, activos, lugares, trabajos y pantallas) que la IA completa al crear la empresa.
- **Efemérides:** posiciones planetarias reales para ventanas de lanzamiento y demora de señal.

## Relacionado

El repo `tsc-api-studio` (una API de práctica) maneja "naves" con "gas". Es una coincidencia simpática, pero no es base de este proyecto.
