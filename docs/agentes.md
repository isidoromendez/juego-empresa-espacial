# Agentes

Todas las personas del juego son agentes: empleados, candidatos, clientes, proveedores, gente de otras estaciones.

## Cada agente tiene (propuesta)

- **Perfil:** nombre, edad, origen, puesto, experiencia, habilidades.
- **Personalidad:** cómo habla, qué le importa, qué le molesta.
- **Lo que no dice:** defectos ocultos, ambiciones, problemas personales.
- **Ubicación actual:** en qué estación, nave o base está. Define la demora de la señal.
- **Memoria:** lo que pasó con el dueño y con otros agentes.
- **Relación con el dueño:** confianza, lealtad, roces. Se arma con el tiempo según cómo lo trataste.

## Los agentes toman la iniciativa

No esperan a que les hables. Te escriben cuando pasa algo:

- El **capitán** te manda un mensaje porque tuvo una avería o necesita algo.
- La gente de **una estación de tu empresa** te reporta un problema.
- Un **cliente** pide, a través de ventas, hablar directamente con el dueño.

Y vos podés escribirle a cualquiera de tu equipo, o a otros agentes del sistema.

## Cómo decide un agente (decidido por Isidoro, 16/12/2026)

Es el eje del juego. **No hay reglas fijas de cómo se maneja la empresa**: el motor pone las leyes del mundo (física, tiempos, plata) y los miembros del equipo toman las decisiones del trabajo, cada uno a su manera.

- Cada miembro decide, según su puesto, su personalidad y su relación con el dueño, si **resuelve solo**, **se lo pregunta al dueño**, **lo deduce de algo que el dueño dijo antes** o **se lo delega** a otro. Si tiene una duda, es él quien se la plantea al dueño; el diseño no se la resuelve de antemano.
- Cada jugador tiene una empresa distinta y la quiere manejar distinto (que el gerente apruebe lo de rutina, que proponga y el dueño confirme, que aplique criterios que el dueño le dio, otra cosa). Todas son válidas y el comportamiento tiene que poder adaptarse a eso.
- Ejemplo: **cuándo vuelve una nave y qué pedidos se aceptan** lo deciden el gerente de operaciones (que es quien evalúa y confirma los pedidos, sin que el dueño tenga que mirarlos todos) y el piloto (que aporta lo que ve de las condiciones en el espacio). No hay un plazo fijo ni una regla del motor que mande la nave de vuelta: la nave no hace nada por sí misma.
- Cuidado con el costo: decidir como persona suele pedir IA. Sigue valiendo "si no se lee, no se gasta IA"; qué decide el motor con perfiles y qué decide la IA queda como pregunta abierta ([preguntas-abiertas.md](preguntas-abiertas.md)).

## Agentes que hablan entre ellos

- RRHH entrevista candidatos.
- Ventas negocia con clientes.
- El equipo se coordina para resolver los pedidos.

El dueño puede leer esas conversaciones o pedir resúmenes.

## Demora de la señal

El motor conoce la posición de cada agente y calcula la demora de **cada mensaje**:

- Misma estación u órbita cercana: charla en vivo.
- Con la Luna: alrededor de un segundo; casi en vivo.
- Con Marte o más lejos: no hay charla en vivo, son mensajes que van y vienen, y el chat lo muestra (por ejemplo, "llega en 14 min").

## Costos (para tener en cuenta)

Cada conversación entre agentes consume llamadas al modelo. Con un plan gratuito hay límites, así que conviene que muchas cosas pasen "fuera de cámara" con reglas simples y que el modelo se use sobre todo cuando el jugador conversa o lee algo.
