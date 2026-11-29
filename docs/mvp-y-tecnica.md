# MVP y opciones técnicas

## Alcance del primer MVP (propuesta)

Lo mínimo para probar si la experiencia engancha:

- **Una empresa**, creada por el jugador con su descripción libre.
- **Un agente de RRHH** ya contratado.
- **Un aviso** para un puesto.
- **Tres candidatos** generados por el motor.
- **La entrevista** entre RRHH y cada candidato, con un informe final para que el dueño decida.
- **Un pedido** de un cliente, y que el equipo o el cliente le escriban al dueño.
- Lugares: **órbita terrestre y la Luna** (rutas cortas, demora de señal chica).

## Modelo de lenguaje

Descartado: correr el modelo en el navegador (WebLLM). Pide equipos potentes y los modelos chicos son flojos para esto.

Para un MVP o demo alcanza con una API de **plan gratuito**:

- **Gemini con Firebase AI Logic**: encaja con el stack de siempre (Firebase), se llama desde la PWA sin backend propio y App Check protege la clave.
- Alternativas: **Groq** u **OpenRouter**, con modelos abiertos gratis y rápidos.
- Ojo: todos tienen **límites de uso**, y en los planes gratuitos el proveedor puede usar las conversaciones para mejorar sus modelos. No meter datos sensibles.

## Piezas técnicas a pensar (propuesta)

- **Mundo persistente en tiempo real:** el mundo tiene que avanzar aunque la app esté cerrada. Una opción es calcular el estado "al abrir" según el tiempo pasado, y usar Cloud Functions programadas solo para los eventos que generan notificaciones.
- **Datos:** Firestore para empresas, agentes, conversaciones y eventos.
- **Notificaciones push:** Firebase Cloud Messaging en la PWA.
- **Demora de señal:** cada mensaje guarda cuándo se envió y cuándo "llega", según la posición de los dos agentes.
- **Plantillas de rubro:** un esquema (personas, activos, lugares, trabajos y pantallas) que la IA completa al crear la empresa.
- **Costos de IA:** decidir qué conversaciones corren con el modelo y cuáles se resuelven con reglas.

## Relacionado

El repo `tsc-api-studio` (una API de práctica) maneja "naves" con "gas". Es una coincidencia simpática, pero no es base de este proyecto.
