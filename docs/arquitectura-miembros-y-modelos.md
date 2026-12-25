# Arquitectura de miembros y modelos (investigación)

> **Estado: investigación del 18/12/2026. Nada de esto está aprobado ni implementado.** Sale de una charla por voz con Isidoro. La arquitectura vigente sigue siendo la de [arquitectura.md](arquitectura.md) y [arquitectura-backend.md](arquitectura-backend.md). Este documento desarrolla la [idea 14](ideas.md#14-capacidades-los-miembros-actúan-sobre-la-empresa-migración-de-arquitectura) y toca la [idea 8](ideas.md#8-canales-de-comunicación-entre-los-miembros-del-equipo) (canal de la empresa).
>
> **Cómo se marca cada cosa:** **Planteado por Isidoro** = lo propuso él. **Confirmado por Isidoro** = lo propuso Claude y él dijo que sí. **(propuesta)** = lo propuso Claude y todavía no lo confirmó. Nada pasa a [decisiones.md](decisiones.md) hasta que Isidoro cierre este documento.
>
> **Cómo están hechos los diagramas:** en Mermaid, como los de [c4.md](c4.md), para que GitHub los muestre sin herramientas extra. Verde, servicio de miembros · azul, modelos · gris, externo.

## 1. La idea en una frase

Separar **quién decide** de **sobre qué se decide**.

Hoy los miembros del equipo viven pegados al motor del juego: Tomás decide con código escrito a mano para él (`gerencia.ts`), y su memoria, sus posturas y su historial están dentro del mismo documento del mundo. La propuesta de Isidoro es partir eso en dos piezas con un contrato entre ellas:

- **Servicio de miembros:** donde viven los miembros, con su personalidad, su memoria, su historial y la manera en que deciden. No sabe nada de naves ni de empresas.
- **Modelos:** donde vive la verdad de lo que se opera. Hay tres tipos: la **empresa**, los **activos** (como una nave, que pertenece a la empresa) y el **entorno** (el calendario, la física y los canales). Cada modelo guarda su estado y **expone funciones**.

```mermaid
flowchart LR
  classDef hoy fill:#eeeeee,stroke:#888888,color:#222222
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff

  h["<b>Hoy: todo en el motor</b> (packages/motor)<br/>agenda, física, pedidos, economía<br/>+ memoria, posturas, historial, lectura<br/>+ la decisión de Tomás escrita a mano"]:::hoy

  subgraph propuesto ["Propuesto: dos piezas con un contrato"]
    direction TB
    m["<b>Modelos</b><br/>Entorno, Empresa, Activos<br/>guardan la verdad y exponen funciones"]:::modelo
    s["<b>Servicio de miembros</b><br/>quién decide y cómo<br/>personalidad, memoria, historial"]:::miembros
    m <-->|"despertar con contexto<br/>acción propuesta"| s
  end

  h ==> propuesto
```

**Por qué conviene (Planteado por Isidoro):** que sea mucho más escalable, mantenible y testeable; que sumar una capacidad sea publicar una función en un modelo y no escribir código nuevo para cada miembro (es la idea 14); y que el servicio de miembros, al no saber nada del espacio, pueda servir a otras verticales ([verticales.md](verticales.md)). Isidoro lo vio como una forma de trabajar novedosa: un sistema que no es solo programático, donde parte del comportamiento sale de personas con IA y el código pone los límites y la verdad del entorno.

**Qué no cambia:** "la IA propone, el motor dispone". Ahora el que dispone es el modelo: el miembro propone una función y el modelo la valida y la ejecuta.

## 2. Mapa: qué servicio hace qué

```mermaid
flowchart TB
  classDef persona fill:#08427b,stroke:#052e56,color:#ffffff
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff

  jugador["<b>Jugador</b><br/>PWA en el celular"]:::persona

  subgraph modelos ["Servicio de modelos: la verdad del entorno"]
    mundo["<b>Modelo Entorno</b><br/>calendario y despertadores<br/>física y demora de la luz<br/>canales y mensajes en tránsito"]:::modelo
    empresa["<b>Modelo Empresa</b><br/>caja, sueldos, pedidos<br/>contratar, despedir, aceptar un pedido"]:::modelo
    activos["<b>Modelos de Activos</b><br/>naves y otros<br/>combustible, quemados, reparar"]:::modelo
    empresa -->|"posee"| activos
  end

  subgraph miembros ["Servicio de miembros: quién decide y cómo"]
    ficha["<b>Ficha y personalidad</b><br/>incluye lo oculto"]:::miembros
    memoria["<b>Memoria</b><br/>criterios, recuerdos, posturas<br/>costumbres, hábito de respuesta<br/>suscripciones"]:::miembros
    historial["<b>Historial</b><br/>hechos claros de cada decisión"]:::miembros
    decide["<b>Motor de decisión en tres capas</b><br/>1 memoria · 2 la IA elige del catálogo<br/>3 consulta al dueño"]:::miembros
    decide -->|"lee"| memoria
    decide -->|"lee"| ficha
    historial -.->|"lectura periódica<br/>propone posturas"| memoria
  end

  gemini["<b>Gemini</b><br/>capa 2, redactar y<br/>escribir la memoria"]:::externo

  jugador -->|"comandos y mensajes"| modelos
  modelos -->|"lee en vivo<br/>solo lectura"| jugador
  modelos -->|"1. despertar: contexto y<br/>catálogo de funciones"| miembros
  miembros -->|"2. acción propuesta"| modelos
  miembros -.-> gemini
```

La PWA sigue leyendo Firestore en vivo y mandando comandos, como en [arquitectura.md](arquitectura.md). **(propuesta)** La PWA nunca le habla directo al servicio de miembros: todo pasa por un modelo (por ejemplo, el canal), así el servicio de miembros no queda expuesto y lo oculto no sale a la red.

### Quién es dueño de qué

| Cosa | Dueño | Nota |
|---|---|---|
| La hora del entorno, el calendario y los despertadores | Modelo Entorno | Un solo reloj. Hoy es `agenda.ts`. |
| La física: distancias, Δt, trayectorias, efemérides | Modelo Entorno | Hoy `espacio.ts`, `trayectoria.ts`, `tiempo.ts`. |
| Canales y mensajes en tránsito | Modelo Entorno | Hoy `comunicaciones.ts`. |
| Caja, sueldos, pedidos, contratar, despedir, aceptar un pedido | Modelo Empresa | Hoy `economia.ts`, `pedidos.ts`, `contratacion.ts`. |
| Naves: combustible, quemados, reparaciones | Modelos de Activos | Pertenecen a la empresa. Se enlaza con la [idea 16](ideas.md#16-fases-del-vuelo-con-física-real-combustible-ventana-quemados-y-crucero). |
| Qué puesto ocupa un miembro y cuánto cobra | Modelo Empresa | Es lo que decía [decisiones.md](decisiones.md): el sueldo vive en las finanzas de la empresa. |
| Ficha, personalidad, rasgos y defectos ocultos | Servicio de miembros | Lo oculto no sale de ahí. |
| Memoria, historial, posturas, tope de IA por miembro | Servicio de miembros | Hoy `memoria.ts`, `posturas.ts`, `historial.ts`, `lectura.ts`. |
| Las tres capas de decisión | Servicio de miembros | Planteado por Isidoro: viven de ese lado, no del lado del entorno. |

> **Vocabulario, decidido por Isidoro (19/12/2026):** **mundo** es solo el documento de cada jugador (`m-{uid}`, [arquitectura.md](arquitectura.md)). **Entorno** es el modelo del reloj, la física, el calendario y los canales. Las dos palabras no se mezclan. (`nucleo.ts` es un archivo del código, no un concepto de diseño.)

## 3. Los modelos

Planteado por Isidoro: todos los modelos tienen la misma forma. Guardan **estado**, exponen **funciones** y pueden **agendar eventos** en el calendario. Cada función dice qué puestos la pueden usar.

```mermaid
flowchart LR
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff

  subgraph mundoM ["Modelo Entorno"]
    cal["Calendario<br/>una sola agenda<br/>cada evento con dueño"]:::modelo
    fis["Física<br/>distancias, Δt<br/>trayectorias"]:::modelo
    can["Canales<br/>mensajes en tránsito"]:::modelo
  end

  emp["<b>Empresa</b><br/>una por jugador"]:::modelo
  nave["<b>Activo: nave</b>"]:::modelo
  otro["<b>Otros activos</b><br/>maquinaria, un depósito<br/>un área o responsabilidad"]:::modelo

  rrhh["Miembro: RRHH"]:::miembros
  ger["Miembro: gerente de operaciones"]:::miembros
  pil["Miembro: piloto"]:::miembros

  emp -->|"posee"| nave
  emp -->|"posee"| otro
  emp -->|"agenda eventos"| cal
  nave -->|"agenda eventos"| cal
  nave -->|"usa"| fis
  can -->|"calcula la demora con"| fis
  can -->|"agenda la entrega en"| cal

  rrhh -.->|"opera lo de gente"| emp
  ger -.->|"opera lo de pedidos y naves"| emp
  pil -.->|"opera la nave que le toca"| nave
```

Ejemplos de funciones (ilustrativos; el catálogo real se diseña más adelante):

| Modelo | Funciones posibles | Quién las usa |
|---|---|---|
| Empresa | publicar un aviso, ver candidatos, contratar, despedir | RRHH |
| Empresa | aceptar un pedido, asignar una nave | Gerente de operaciones |
| Empresa | cambiar el día de pago ([idea 11](ideas.md#11-cambiar-el-día-de-pago-de-los-sueldos)) | Quien lleve las cuentas, o el dueño |
| Nave | cargar combustible, esperar la ventana, hacer un quemado, frenar, repararse | Piloto |
| Calendario | agendar un despertador, cancelarlo, ver mi agenda | Todos, cada uno sobre lo suyo |
| Canal | enviar un mensaje, leer los mensajes | Los que participan |

**Planteado por Isidoro:** el piloto opera la nave pero no puede operar sobre la empresa; RRHH opera las funciones de RRHH. Y como ya está decidido en la idea 14 (18/12/2026): las capacidades las trae el **puesto** y el **dueño puede dar más hablando**; si nadie tiene la que hace falta, la necesidad le llega al dueño como una decisión.

## 4. Los miembros

> **Decidido por Isidoro (19/12/2026):** el servicio de miembros es un **proveedor de personas**; ver las secciones 18 y 19.

Planteado por Isidoro: los miembros son **reactivos**. Trabajan a demanda y no tienen reloj propio.

```mermaid
flowchart TB
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef persona fill:#08427b,stroke:#052e56,color:#ffffff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff

  subgraph miembro ["Un miembro: vive en el servicio de miembros"]
    ficha["<b>Ficha</b><br/>identidad, personalidad<br/>rasgos y defectos ocultos"]:::miembros
    mem["<b>Memoria</b> (el objeto de configuración)<br/>criterios del dueño · recuerdos · posturas<br/>costumbres de trabajo · hábito de respuesta<br/>suscripciones"]:::miembros
    hist["<b>Historial</b><br/>hechos claros, escritos solo por código"]:::miembros
  end

  duenio["Dueño habla con el miembro en un chat"]:::persona
  trato["Cómo lo trata el dueño<br/>y lo que le pasa"]:::persona
  ia["Gemini escribe la memoria<br/>según el carácter del miembro"]:::externo
  dec["Motor de decisión<br/>(sección 8)"]:::miembros

  duenio --> ia
  trato --> ia
  hist -->|"lectura periódica"| ia
  ia -->|"guarda"| mem
  mem -->|"la lee"| dec
  ficha -->|"la lee"| dec
```

- **Planteado por Isidoro:** la memoria entera (criterios, posturas, costumbres, hábito de respuesta) la **escribe la IA**, interpretando el carácter del miembro y la cultura del dueño, y se va moldeando con el trato y con lo que pasa. El motor solo la **lee**. Es lo que ya estaba decidido el 17/12/2026 (el objeto de configuración persistente, que se sigue llamando "memoria").
- **Planteado por Isidoro:** lo caro (que la IA escriba la memoria) pasa de vez en cuando; lo barato (leerla y decidir) pasa todo el tiempo.
- **Hábito de respuesta (Planteado por Isidoro):** cada miembro guarda en su memoria un rango de cuánto suele tardar en contestar. Juan Carlos contesta entre 30 segundos y 2 minutos; otro, entre 10 y 20. Al despertarlo por un mensaje, el motor sortea un valor dentro de su rango y agenda el despertador, **sin llamar a la IA** para saber cuándo contesta. El rango sale de la personalidad y la IA lo puede ajustar. **(propuesta)** El rango puede variar con el contexto (más rápido si es urgente, más lento si está ocupado), con el mismo mecanismo de las posturas.
- **(propuesta) Cuándo se ajusta la memoria:** de forma periódica, con la lectura que ya está decidida (cada tanto, no por evento), más una excepción para eventos fuertes. Así no se gasta IA por cada cosa chica. Se mantienen los topes ya aprobados (20 llamadas de IA por día por miembro).
- **(propuesta) Historial:** los hechos nacen en los modelos (llegó un pedido, venció otro) y el servicio de miembros los anota **a quien decidió**, como ya está decidido. Para eso el modelo tiene que recordar quién decidió (hoy es `decididoPor` en el pedido) y avisar el resultado.

## 5. El contrato entre las dos piezas

El entorno y el miembro hablan con un contrato simple. Planteado por Isidoro: el entorno le pide algo a un miembro, el miembro responde con sus tres capas y el entorno no sabe ni le importa cómo la resolvió.

```mermaid
sequenceDiagram
  autonumber
  participant M as Modelo (Entorno, Empresa o Activo)
  participant S as Servicio de miembros
  participant IA as Gemini

  M->>S: despertar con miembro, hora del entorno, motivo, novedades y catálogo con estado
  Note over S: capa 1 - memoria y personalidad, sin IA
  alt la memoria no cubre el caso y hay duda real
    S->>IA: elegir una función del catálogo (capa 2, con tope por miembro)
    IA-->>S: función propuesta
  end
  S-->>M: acción propuesta
  Note over M: valida permisos del puesto, estado y límites
  M->>M: ejecuta la función o la rechaza con motivo
  M-->>S: resultado, y un hecho para el historial si fue claro
```

**(propuesta) Qué viaja:**

| Sentido | Contenido |
|---|---|
| Del modelo al miembro: **despertar** | Quién es el miembro, la hora del entorno, por qué lo despiertan (llegó un mensaje, cambió algo de su área, sonó su despertador), las novedades y el **catálogo de funciones** de su puesto, cada una con su estado. |
| Del miembro al modelo: **acción propuesta** | Una de estas: llamar una función con sus datos, consultar al dueño (llega como decisión, con la prioridad que propone el miembro), agendarse un despertador, redactar un mensaje, o no hacer nada. |

**(propuesta) Reglas del contrato:**

- El miembro **solo ve lo que viene en el despertar**. No lee el estado del modelo por su cuenta.
- **Todo cambio pasa por una función del modelo.** El miembro nunca escribe el estado de los modelos directamente.
- El modelo valida contra el estado de **ahora**, no contra el de cuando despertó al miembro, y rechaza con un motivo si algo cambió.
- Cada despertar lleva un identificador: si se repite, no se ejecuta dos veces (el trabajo programado corre cada 10 minutos y puede reintentar).
- Cómo viaja (una API, un MCP, otra cosa) **no importa por ahora** (Isidoro). El catálogo se parece a lo que publica un MCP, y eso sería sano.

## 6. Un solo calendario, con dueños

**Planteado por Isidoro:** el calendario pertenece al entorno, no a la empresa, y es una **sola agenda** con eventos de distintos dueños. Cada uno ve lo suyo y el modelo Entorno ve todo y puede actuar sobre la agenda completa. El jugador, si algún día hace falta mostrarle un calendario, vería solo lo suyo (por ejemplo, el pago de sueldos) y nunca los despertadores de los miembros. Hoy no hay pantalla de calendario.

```mermaid
flowchart TB
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff

  reloj["<b>Reloj del entorno</b><br/>uno solo<br/>en las pruebas se adelanta"]:::modelo

  subgraph cal ["Calendario del entorno: una sola línea de tiempo"]
    e1["Evento de empresa<br/>día de pago de sueldos"]:::modelo
    e2["Evento de activo<br/>llega la nave, termina el quemado"]:::modelo
    e3["Entrega de un mensaje<br/>a la hora que marca la luz"]:::modelo
    e4["Despertador de un miembro<br/>lo agenda el propio miembro"]:::miembros
  end

  reloj -->|"avanza"| cal
  e1 -->|"vence"| r1["La empresa aplica su regla"]
  e2 -->|"vence"| r2["El activo cambia de estado"]
  e3 -->|"vence"| r3["El entorno entrega el mensaje<br/>y despierta al destinatario"]
  e4 -->|"vence"| r4["El entorno despierta al miembro"]
  r3 --> serv["Servicio de miembros"]:::miembros
  r4 --> serv
  serv -.->|"agendarme: función del calendario"| e4
```

| Tipo de evento | Dueño | Ejemplo | ¿Lo vería el jugador? |
|---|---|---|---|
| De empresa | Empresa | día de pago de sueldos | Sí |
| De activo | El activo | llega la nave, termina el quemado | Sí, como cuenta regresiva en Operaciones |
| Entrega de mensaje | El canal | un mensaje a Marte llega a las 14:32 | Sí, como TX, RX y ACK |
| Despertador | El miembro | "mirá si hay piloto en dos días" | No |

**Fuentes de despertar de un miembro.** Hay tres, y coinciden con el patrón que usan los agentes persistentes actuales:

1. **Eventos del entorno:** llega un mensaje, cambia algo de su área.
2. **Horarios que pone el juego:** **(propuesta)** unos despertadores base por puesto, para que un miembro no se quede sin arrancar nunca.
3. **Horarios que se pone el propio miembro:** Isidoro lo pensó igual: el agente se agenda a sí mismo, pero el control de la agenda queda afuera.

**(propuesta) Límites que pone el calendario, no el miembro:**

- Un tope de despertadores pendientes por miembro y una separación mínima entre uno y otro, para que nadie se despierte cada minuto y dispare el costo.
- Un chequeo barato **antes** de despertar al miembro: el motor mira si hay algo que pida criterio y recién ahí lo llama. Encaja con "si no se lee, no se gasta IA".
- No avisar dos veces por lo mismo: si la condición sigue igual, no se vuelve a despertar hasta que cambie.
- Poder **frenar** a un miembro sacándole los disparadores. Cancelar una corrida sola no alcanza, porque se vuelve a despertar.

> Referencias que se consultaron en la charla para el patrón (blogs de prácticas, **no** documentación oficial; sirven de orientación y ninguna mide si el diseño mejora resultados): [agentes persistentes](https://agentpatterns.ai/patterns/agent-design/persistent-agents/) y [tareas programadas con chequeo previo](https://zylos.ai/research/2026-12-01-script-gated-scheduled-agent-tasks/).

## 7. Funciones según el estado

**Planteado por Isidoro:** las funciones disponibles dependen del estado del modelo en ese momento, pero el miembro tiene que **conocer todas las que existen**. El piloto sabe que existe cargar combustible aunque ahora no se pueda. Eso cambió una propuesta anterior de Claude, que devolvía solo lo disponible.

**(propuesta)** Cada función del catálogo trae su estado y, si no está disponible, el **motivo**. El modelo ya calcula ese motivo, así que no suma trabajo de IA. Con eso el miembro puede razonar y planificar: "ahora no puedo cargar, pero cuando llegue a la órbita sí", y dejarse un despertador para ese momento. Si intenta una que no está disponible, el modelo la rechaza con el motivo.

Ejemplo ilustrativo con una nave. Los estados reales son los de la [idea 16](ideas.md#16-fases-del-vuelo-con-física-real-combustible-ventana-quemados-y-crucero) y todavía no están decididos.

```mermaid
stateDiagram-v2
  direction LR
  state "En órbita de estacionamiento" as Orbita
  state "Quemado de salida" as Quemado
  state "Crucero" as Crucero
  state "Frenado" as Frenado

  [*] --> Orbita
  Orbita --> Quemado: llega la ventana
  Quemado --> Crucero: termina el quemado
  Crucero --> Frenado: llega al destino
  Frenado --> Orbita: entra en la órbita baja

  note right of Orbita
    cargarCombustible - disponible
    esperarVentana - disponible
    quemar - no disponible, todavía no es la ventana
  end note

  note right of Crucero
    cargarCombustible - no disponible, solo en órbita
    corregirRumbo - disponible
  end note
```

Una entrada del catálogo (**propuesta**):

| Campo | Ejemplo |
|---|---|
| Nombre | `cargarCombustible` |
| Descripción en lenguaje claro | "Carga propelente en la nave mientras está en una órbita con depósito." |
| Datos que necesita | cantidad |
| Puestos que la pueden usar | piloto, gerente de operaciones |
| Estado ahora | no disponible |
| Motivo | "En pleno crucero no se puede cargar, solo en órbita." |

Sumar un modelo nuevo (otra vertical) es publicar su catálogo, sin tocar el servicio de miembros. Y darle una capacidad a un miembro hablando es sumar una función a su lista.

## 8. Cómo decide un miembro: las tres capas

**Planteado por Isidoro (corrigiendo a Claude):** las tres capas viven del lado de los miembros, no del entorno. El entorno pide y recibe una respuesta; para él las tres son lo mismo.

```mermaid
flowchart TD
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef persona fill:#08427b,stroke:#052e56,color:#ffffff

  inicio["El entorno despierta al miembro<br/>con contexto y catálogo"]:::modelo --> c1
  c1{"<b>Capa 1</b>: ¿la memoria cubre el caso?<br/>criterios del dueño, posturas, personalidad"}
  c1 -->|"sí: barato, sin IA, siempre igual"| ok["Acción propuesta"]:::miembros
  c1 -->|"no"| q2{"¿Hay una función del catálogo que sirva<br/>y queda cupo de IA del miembro?"}
  q2 -->|"sí"| c2["<b>Capa 2</b>: la IA elige una función<br/>del catálogo"]:::miembros
  q2 -->|"no"| c3["<b>Capa 3</b>: consulta al dueño<br/>llega como decisión"]:::persona
  c2 --> val{"¿El modelo la valida?"}
  val -->|"sí"| ok
  val -->|"no, con motivo"| c3
  ok --> ejec["El modelo ejecuta la función"]:::modelo
  c2 -.->|"si salió bien puede quedar<br/>como postura"| mem["Memoria"]:::miembros
```

1. **Capa 1, la memoria (el motor, barato).** Ya está decidido (16 al 18/12/2026): si un criterio del dueño o una postura cubre el caso, decide el motor y la IA no entra. Decide siempre igual ante lo mismo, se puede probar y casi no gasta IA.
2. **Capa 2, la IA elige del catálogo (propuesta).** Entra solo cuando ninguna cubre el caso y hay duda real, con el tope diario por miembro que ya existe. Propone una función y el modelo la valida. Hoy la IA solo propone guardar criterios, costumbres y recuerdos; esto la amplía a elegir funciones.
3. **Capa 3, consultar al dueño (decidido el 18/12/2026, idea 14).** Si no hay función ni criterio para algo, la necesidad le llega al dueño como una decisión.

**(propuesta) Aprendizaje:** lo que la IA resuelve bien en la capa 2 puede guardarse como postura, y la próxima vez ya responde la capa 1. Así el costo baja con el tiempo.

**Eje central:** nada de esto vuelve fijas las decisiones. Que RRHH tenga la función "publicar aviso" no significa que siempre la use: depende de su personalidad, de lo que sabe del dueño y de su memoria ([agentes.md](agentes.md)).

## 9. Un mensaje con demora de la luz

**Planteado por Isidoro:** la demora de la luz se maneja con el mismo calendario. El mensaje queda cargado en la agenda y se procesa al llegar a destino. Después puede haber una segunda demora, la de la persona: puede estar ocupada y contestar más tarde.

```mermaid
sequenceDiagram
  autonumber
  actor J as Jugador
  participant C as Canal (modelo)
  participant W as Entorno (física y calendario)
  participant S as Servicio de miembros

  J->>C: enviar un mensaje a un miembro que está en Marte
  C->>W: cuánto tarda la luz hasta el destinatario
  W-->>C: demora física, por ejemplo 14 minutos
  C->>W: agendar la entrega a la hora de llegada
  Note over J,C: el jugador ve TX y después RX y ACK a medida que pasan
  W->>S: a la hora de llegada, despertar al miembro con el mensaje
  Note over S: capa 1 - leer, contestar o dejar para después, y sortear cuándo según su hábito de respuesta
  S->>W: agendarme un despertador entre 10 y 20 minutos
  W->>S: suena el despertador
  S-->>C: propone enviar la respuesta
  C->>W: agendar la entrega de vuelta, con su propia demora de luz
  W->>J: llega la respuesta
```

Hay **dos demoras distintas**:

- **La física:** la calcula el entorno con las posiciones de los planetas y no se discute.
- **La humana:** la decide el miembro según su personalidad y lo que esté haciendo, con su hábito de respuesta y sin IA.

**(propuesta) "El entorno hace de cartero":** el miembro nunca ve el mensaje antes de que llegue, porque no existe para él hasta que el entorno se lo entrega. Así la ciencia dura queda protegida en un solo lugar y el servicio de miembros no tiene que autolimitarse. La alternativa, que el servicio de miembros lo sepa todo y se frene solo, es más simple pero un error ahí rompería la física del juego.

La PWA ya muestra TX, RX y ACK, así que **la migración no cambia lo que ve el jugador**.

## 10. Canales

**Planteado por Isidoro:** por ahora hacen falta dos clases de canal. Cada jugador habla en **privado con cada miembro**, y cada empresa tiene un **canal de la empresa donde están todos los miembros** (más el dueño). Nada más por ahora. **Confirmado por Isidoro:** esto anota la primera parte de la [idea 8](ideas.md#8-canales-de-comunicación-entre-los-miembros-del-equipo) como requisito de esta arquitectura. La segunda parte (canales entre miembros que los crean ellos, con o sin el dueño) queda como idea.

Encaja sin forzar nada. **El canal es otro modelo, como los demás**, de la misma forma que los demás: guarda los mensajes y expone la función "enviar mensaje". Un canal privado es un canal con dos participantes y el de la empresa es el mismo modelo con todos adentro.

```mermaid
flowchart TB
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef persona fill:#08427b,stroke:#052e56,color:#ffffff

  duenio["Dueño"]:::persona

  subgraph canales ["Canales: un mismo modelo, distintos participantes"]
    emp["<b>Canal de la empresa</b><br/>todos los miembros y el dueño"]:::modelo
    p1["Privado: dueño y gerente de operaciones"]:::modelo
    p2["Privado: dueño y RRHH"]:::modelo
    p3["Privado: dueño y piloto"]:::modelo
  end

  duenio --> emp
  duenio --> p1
  duenio --> p2
  duenio --> p3

  emp -->|"si el mensaje le toca<br/>mención, tema del puesto, pregunta directa"| m1["Miembros a los que se despierta"]:::miembros
  emp -.->|"al resto no se lo despierta"| m2["Miembros a los que no les toca"]:::miembros
```

**El riesgo es el costo de IA.** Con un grupo, cada mensaje puede despertar a N miembros y cada uno podría llamar a la IA. Lo que ya trae la arquitectura como freno:

- En un grupo, la respuesta correcta suele ser **leer y no contestar**, y eso lo resuelve la capa 1 sin IA.
- **(propuesta)** El canal despierta a un miembro solo si el mensaje le toca (mención, tema de su puesto o pregunta directa). Es el mismo mecanismo de suscripciones de la sección 11.
- **(propuesta)** Un tope de intercambios entre miembros por canal, para evitar respuestas en cadena sin fin.
- **Planteado por Isidoro:** si el costo sigue alto, se puede bajar después trabajando directamente sobre el servicio de miembros.

En el canal de la empresa el dueño puede leer todo porque está adentro. La privacidad de los canales entre miembros **sin** el dueño sigue pendiente (idea 8).

## 11. Cuando cambia el entorno

**Planteado por Isidoro:** si cambia el entorno, el que avisa es el entorno. El miembro no puede notar algo que no está viendo. Se avisa con lo mismo que ya existe: un evento que despierta al miembro con el contexto nuevo, sin un mecanismo aparte.

**Confirmado por Isidoro:** para no despertar a media empresa por cada cambio, cada miembro se **suscribe** a lo que le toca según su puesto. Las suscripciones son parte de su configuración (de su memoria).

| Puesto | Se le avisa de cambios en… |
|---|---|
| Gerente de operaciones | pedidos y naves |
| RRHH | gente (candidatos, renuncias, clima del equipo) |
| Piloto | su nave y las condiciones del espacio ([idea 9](ideas.md#9-clima-espacial-real-noaa-swpc)) |

Lo que haga el miembro con el aviso lo decide su memoria. Si una postura sigue valiendo, la mantiene. Si no, la revisa, y ahí puede entrar la IA con el tope de siempre. Ejemplo: si cambia la economía, una postura vieja como "los pedidos chicos aceptalos" puede dejar de servir.

## 12. Dónde está hoy cada cosa y adónde iría

Según el comentario de cabecera de cada módulo de `packages/motor/src`. Es solo para ubicar piezas: **no se mueve nada todavía**.

| Hoy | Adónde iría | Qué es |
|---|---|---|
| `agenda.ts` | Modelo Entorno, calendario | Agenda de eventos y avance del tiempo del juego |
| `espacio.ts`, `tiempo.ts`, `trayectoria.ts`, `lugares.ts` | Modelo Entorno, física | Posiciones, Δt, fecha del juego, viaje Tierra–Luna, lugares |
| `comunicaciones.ts` | Modelo Entorno, canales | Mensajes con demora de señal |
| `economia.ts`, `pedidos.ts`, `contratacion.ts`, `partida.ts`, `ecosistema.ts` | Modelo Empresa | Caja y sueldos, pedidos, avisos y candidatos, mundo inicial, empresas simuladas |
| `rutas.ts`, `eventosDeViaje.ts` | Modelos de Activos y Entorno | Rutas de una nave, sucesos en pleno viaje |
| `decisiones.ts` | Modelo Empresa (la decisión que le llega al dueño) | Decisiones con plazo, costo y riesgo; es la capa 3 |
| `operaciones.ts`, `gerencia.ts` | Servicio de miembros, capa 1; y la función "aceptar pedido" en la Empresa | Hoy el gerente decide con código escrito para él |
| `memoria.ts`, `posturas.ts`, `historial.ts`, `resultados.ts`, `lectura.ts`, `errores.ts`, `casos.ts`, `personas.ts`, `propuestas.ts` | Servicio de miembros | Memoria, posturas, historial, lectura periódica, errores claros, casos no cubiertos, ficha |
| `prioridades.ts` | Contrato compartido | La prioridad de un aviso la propone el miembro y la aplica el entorno al avisar |
| `nucleo.ts` | Se parte (sección 17) | Un solo tipo juntaba todo el estado; cada modelo pasa a ser dueño de su pedazo |
| `mundo.ts` | Se parte (sección 17) | El avance del reloj es del Entorno; los eventos de pago son de la Empresa |
| `proyecciones.ts` | Capa de aplicación | Arma lo que ve la PWA leyendo de todos los modelos |
| `azar.ts` | Biblioteca común mínima | Sin estado propio; cada módulo guarda su contador |
| `informe.ts` | Desaparece (sección 17) | Era una regla fija de RRHH; pasa a ser comportamiento de un miembro más |

## 13. Qué se mantiene de lo aprobado

Los principios de [arquitectura.md](arquitectura.md), sección 3:

| Principio | Cómo queda |
|---|---|
| La IA propone, el motor dispone | Se mantiene. Dispone el modelo: valida permisos, estado y límites. |
| Servidor autoritativo | Se mantiene. Los modelos son la autoridad. El servicio de miembros nunca escribe el estado de los modelos. |
| Si no se lee, no se gasta IA | Se mantiene y mejora: el miembro es reactivo y solo se lo despierta cuando algo le toca. |
| Lo oculto se guarda aparte | Se mantiene. Personalidad y defectos viven en el servicio de miembros y no salen a la PWA. |
| Motor puro y determinístico | Se mantiene en los modelos y en la capa 1. La capa 2 usa IA detrás de un puerto, como hoy. Con **un solo reloj** se siguen pudiendo simular semanas rápido. |
| Todo por mundo | Se mantiene: cada servicio indexa por mundo. |
| Simple primero | **Estaba en tensión:** dos servicios suman complejidad. **Decidido por Isidoro (19/12/2026):** se empieza por dos módulos separados en el mismo repo, no por dos despliegues (sección 15). |

## 14. Riesgos y preguntas abiertas

**Riesgos (de Claude):**

1. **Latencia y costo de dos servicios.** Cada despertar es una llamada entre servicios. Lo atenúan que el miembro es reactivo y que la capa 1 es barata, pero hay que medirlo antes de comprometerse. Es la duda más grande.
2. **Consistencia.** El miembro propone sobre lo que vio al despertar y el modelo ejecuta sobre el estado de ahora. Puede haber cambiado. Por eso el modelo valida otra vez y rechaza con motivo.
3. **Atribución al historial.** El hecho nace en el modelo y se anota en el miembro. Si el modelo no recuerda quién decidió, el historial se llena de hechos de nadie (ya pasó una vez con Tomás).
4. **Un solo reloj y las pruebas.** El servicio de miembros no puede tener tiempo propio. La simulación rápida tiene que poder adelantar el calendario con miembros falsos y con los reales.
5. **Tamaño del documento del mundo.** Hoy memorias e historiales están dentro del documento del mundo, con límite de 1 MiB. Pasarlos al proveedor de personas no alcanza por sí solo, porque el límite es por documento: hace falta un documento por persona y poda del historial (sección 19.1). Eso ayuda con el riesgo 1 de [decisiones.md](decisiones.md).
6. **Despertadores en cascada.** Sin tope ni separación mínima, un miembro puede dispararse solo y quemar el cupo. Y la "emergencia" sigue siendo una lista cerrada que decide el motor.
7. **Quién cuenta el cupo de IA.** Hoy hay 100 llamadas por jugador y 20 por miembro por día. Con dos servicios hay que decidir quién lleva esa cuenta.
8. **Seguridad.** El servicio de miembros ve lo oculto. El modelo no debe aceptar una acción de un miembro sin el permiso de su puesto.

**Preguntas para Isidoro:**

- ~~¿"Servicio" quiere decir ya un despliegue aparte o primero módulos separados en el mismo repo?~~ **Decidido por Isidoro (19/12/2026):** dos módulos separados en el mismo repo, con el contrato como única frontera. Si se despliegan por separado se decide después (etapa 6 de la sección 15).
- ¿Los canales son parte del modelo Entorno o un modelo propio?
- ~~¿Cómo se llama el modelo para no confundirlo con el mundo de cada jugador?~~ **Decidido por Isidoro (19/12/2026):** Entorno.
- ~~¿Qué parte de la ficha vive en el servicio de miembros y qué parte es de la empresa?~~ **Decidido por Isidoro (19/12/2026):** puesto y sueldo son de la empresa; personalidad, memoria e historial son del servicio de miembros (sección 17).
- ¿Puede la IA de la capa 2 encadenar varias funciones en un despertar, o elige una por vez?
- La exploración del "proveedor de miembros" para otras verticales (recordatorio puesto para el 25/12/2026): ¿se funde con la idea 14 o es una idea nueva?

## 15. Orden de construcción y criterio de listo de cada etapa

> **Decidido por Isidoro (19/12/2026):** dos módulos separados en el mismo repo, con el contrato como única frontera, y no dos servicios desplegados por separado desde el principio. Lo que sigue es **(propuesta)**: el orden de las etapas y sus criterios de listo. El objetivo es que se pueda avanzar hasta el deploy sin pedir validaciones; frenar solo en los casos de la sección 17.5. **Nada de esto está implementado todavía.**

```mermaid
flowchart TB
  classDef etapa fill:#eeeeee,stroke:#888888,color:#222222
  e0["<b>0. Cerrar el diseño</b><br/>este documento y decisiones.md"]:::etapa
  e1["<b>1. Contrato y topes</b><br/>tipos en packages/contrato<br/>topes de seguridad juntos"]:::etapa
  e2["<b>2. Dos módulos hexagonales</b><br/>mismo repo, solo el contrato<br/>en común, sin cambiar nada visible"]:::etapa
  e3["<b>3. Proveedor de personas</b><br/>almacenamiento propio, una persona<br/>por documento, seguridad básica"]:::etapa
  e4["<b>4. Fuera las reglas fijas</b><br/>pasan a datos de la persona<br/>primera función del catálogo"]:::etapa
  e5["<b>5. Calendario único</b><br/>dueños, despertadores<br/>y avisos de cambios"]:::etapa
  e6["<b>6. Canales y demora de la luz</b><br/>canal de la empresa<br/>y canales privados"]:::etapa
  e7["<b>7. Poda de punta a punta</b><br/>limpieza programada por módulo"]:::etapa
  e8["<b>8. Más adelante</b><br/>decidir si se despliega aparte"]:::etapa
  e0 --> e1 --> e2 --> e3 --> e4 --> e5 --> e6 --> e7 --> e8
```

### 15.1 Criterio de listo común a todas las etapas (propuesta)

- Un PR por etapa (o por ítem de la etapa), con la plantilla del repo. `npm run lint`, `build`, `test` y `arquitectura` en verde.
- Si cambia un prompt o su esquema, se corren los dos circuitos: el de tests con modelo falso y el de prompts contra Gemini real (`functions/prompts/`).
- **Todo lo que crece declara su poda** (sección 20). Una etapa que agrega algo que crece sin techo no está lista.
- **Ninguna constante de tope fuera del archivo de topes.** Un test lo verifica.
- Los documentos quedan al día: lo decidido va a `decisiones.md`.
- **Deploy:** al mergear a `main`, `deploy.yml` publica funciones, reglas de Firestore y la PWA. Cada etapa se despliega sola, y las que no cambian nada visible (1 y 2) también. Después del deploy se verifica con `#diagnostico` y con `leer-firestore.yml` sobre el mundo de prueba.
- **Marcha atrás:** revertir el PR. Los cambios de datos siguen el patrón expandir y contraer: se escribe en lo nuevo y lo viejo a la vez, se verifica, se cambia la lectura y recién en una etapa posterior se borra lo viejo.

### 15.2 Etapa por etapa (propuesta)

| Etapa | Qué se hace | Criterio de listo |
|---|---|---|
| 0. Cerrar el diseño | Este documento queda validado y lo decidido pasa a `decisiones.md`. | Isidoro da el visto bueno del documento. |
| 1. Contrato y topes | En `packages/contrato` (paquete nuevo; `packages/modelo` sigue siendo el contrato con la PWA): los tipos del contrato del proveedor (crear, consultar, despertar, evolucionar, terminar, catálogo con estado, acción propuesta, id de idempotencia), la prioridad de los avisos y el archivo único de topes. No se mueve código. | Los tipos tienen esquema y tests. Todos los topes de seguridad están en un solo archivo y un test falla si aparece uno afuera. Sin cambios de comportamiento. |
| 2. Dos módulos hexagonales | Se reorganiza el código en dos módulos del mismo repo, cada uno con dominio, aplicación, puertos y adaptadores (sección 19). **Orden elegido al implementar:** primero se mueven los módulos que no dependen del estado compartido (`azar` a `packages/comun`; `casos`, `historial`, `memoria`, `posturas` y `personas` a `packages/personas`) y se fijan las reglas de dependencia; lo que sigue enredado con `nucleo.ts` queda en una **lista de deuda explícita** en `dependency-cruiser`, que no admite archivos nuevos y se vacía en las etapas 3 y 4, cuando las personas salen del estado y las reglas fijas desaparecen. | Toda la suite existente pasa sin cambiar resultados. `dependency-cruiser` falla si un módulo nuevo importa al otro por fuera del contrato. Cada paquete nuevo tiene reglas propias. La lista de deuda está escrita en la regla `juego-no-importa-personas`. |
| 3. Proveedor de personas | Almacenamiento propio con **un documento por persona**; operaciones de ciclo de vida y despertar; modelo falso y circuito de Gemini real; **seguridad básica** (sección 21); poda por persona. Se migran las personas del documento del mundo, incluidas Marina y los candidatos, con expandir y contraer. | Ninguna persona vive en el estado del juego. La migración es idempotente y reversible y se probó primero en el mundo de prueba, con respaldo antes de tocar otros mundos. Los casos de ataque de la sección 21 pasan. Reglas e índices de Firestore para lo nuevo (solo servidor). |
| 4. Fuera las reglas fijas | `gerencia.ts`, `informe.ts` y los valores de comportamiento fijos pasan a datos de la persona (17.1). Primera función del catálogo: "aceptar un pedido" en la Empresa. | Ningún valor de comportamiento queda escrito en el código fuera de los topes (test). El circuito contra Gemini real pasa. El catálogo con estado marca las funciones no disponibles. |
| 5. Calendario único | Calendario del entorno con dueño por evento; despertadores solo visibles para el miembro; hábito de tiempo de respuesta como dato de la persona; el entorno avisa los cambios a quienes se suscribieron por puesto. | El jugador ve solo sus eventos. Un despertar duplicado no duplica la acción (idempotencia). Hay un límite de despertares en cascada. Las pruebas del entorno son deterministas con reloj simulado. |
| 6. Canales y demora de la luz | Canal de la empresa con todos los miembros y canales privados con el jugador; los mensajes se agendan en el mismo calendario según la posición de cada uno. | Un mensaje no existe para el destinatario antes de que llegue. La demora sale de la física del entorno. Las reglas de aviso se mantienen. |
| 7. Poda de punta a punta | Limpieza programada de cada módulo, con su propio puerto (sección 20). | Todo lo que crece tiene tope y caducidad. La prueba de carga cubre el documento de una persona y el del mundo. La limpieza diaria corre en los dos módulos. |
| 8. Más adelante | Decidir si el proveedor se despliega por separado. | Se decide con datos de latencia y costo; el cambio es solo de adaptador. |

La idea 14 ya proponía empezar migrando "aceptar un pedido" y después los avisos urgentes; con este orden esa migración llega cuando el contrato y el proveedor ya existen.

## 16. Cómo se relaciona con las demás ideas

| Idea | Relación |
|---|---|
| [7. Lineamientos](ideas.md#7-lineamientos-del-dueño-para-la-empresa) | Son contexto de la empresa que lee quien ejecuta una función. Por ejemplo, RRHH redacta el aviso según la cultura. |
| [8. Canales](ideas.md#8-canales-de-comunicación-entre-los-miembros-del-equipo) | La primera parte, el canal de la empresa, pasa a ser requisito. |
| [2. Onboarding](ideas.md#2-onboarding-guiado-por-un-miembro-del-equipo) | RRHH conduciendo la inducción es el primer caso de uso de las funciones de la Empresa. |
| [16. Fases del vuelo](ideas.md#16-fases-del-vuelo-con-física-real-combustible-ventana-quemados-y-crucero) | Cada fase es un estado de la nave, con sus funciones disponibles o no, y el piloto las ejecuta. |
| [13. Economía](ideas.md#13-qué-tiene-que-traer-la-economía-para-que-haya-errores-claros-y-consecuencias) | Las funciones de la Empresa y de las naves son las que generan los hechos (acierto o error) del historial. |
| [3. Clave propia](ideas.md#3-traer-tu-propia-clave-de-ia-proveedor-y-modelo-a-elección) y [4. Varias empresas](ideas.md#4-varias-empresas-por-cuenta-grupo-de-empresas) | Cada acción de la capa 2 es una llamada de IA más. Con varias empresas el costo se multiplica. |
| [10. App de administración](ideas.md#10-aplicación-de-administración-separada-consolas-de-prueba-y-observación) | Es el lugar natural para ver las capacidades de cada miembro y auditar qué hizo. |
| [11. Día de pago](ideas.md#11-cambiar-el-día-de-pago-de-los-sueldos) | Hoy es un comando del dueño. Podría pasar a ser una función de la Empresa. |
| [Verticales](verticales.md) | El servicio de miembros, sin saber del espacio, es lo que se reutilizaría en otro mundo. |

## 17. Decisiones de implementación

Esta sección junta lo necesario para construir sin volver a preguntar. Lo decidido por Isidoro va marcado; lo demás es **(propuesta)** y se puede ejecutar mientras él no diga otra cosa.

### 17.1 Decidido por Isidoro (19/12/2026)

- **Dos módulos separados en el mismo repo,** con el contrato como única frontera. Si se despliegan por separado se decide más adelante.
- **Vocabulario:** *mundo* es solo el documento de cada jugador (`m-{uid}`); *entorno* es el modelo del reloj, la física, el calendario y los canales. No se mezclan.
- **La ficha de la persona se reparte así:** puesto y sueldo son de la empresa; personalidad, memoria e historial son del servicio de miembros.
- **Las personas deciden como personas y no hay reglas fijas de comportamiento.** Las reglas fijas **desaparecen, no se mudan a otro lado.** Lo que hoy es un número o una lista escrita en el código (tiempo de respuesta, frecuencia y largo del parte, autoridad de gasto, umbrales de las posturas, paso de confianza, frases hechas, `gerencia.ts`) pasa a ser **dato de la persona**, que arranca según su personalidad y puesto y se moldea con el trato.
- **RRHH es un miembro más.** `informe.ts` deja de existir: evaluar a un candidato es una función del catálogo de la jefa de RRHH y ella decide qué nota y cómo lo cuenta, igual que cualquier otro miembro.
- **El módulo de miembros es un proveedor de personas** (sección 18): un servicio que crea, evoluciona y termina personas y las provee con sus características a otros servicios. Hoy es un módulo del mismo repo y su único cliente es el juego, pero queda listo para separarse. Todas las personas viven ahí y en ningún otro lado.
- **Todas las personas funcionan mecánicamente igual,** con la misma arquitectura. Cualquier pieza nueva que haga falta para resolver algo tiene que ser genérica y pasar a ser parte de todas las personas.
- **Arquitectura hexagonal en las dos partes** (sección 19): tanto en el módulo del juego (entorno, empresa, activos y mundos) como en el proveedor de personas, para poder separarlas después sin reescribir.
- **La ubicación de una persona es del entorno** (22.2): es un hecho físico que el entorno necesita para la demora de la luz.
- **Autorización para implementar (19/12/2026):** Isidoro autorizó expresamente mergear PRs de código y desplegar a producción **con el CI en verde**, y que las decisiones ya tomadas en este documento son de quien implementa. Se avisa solo si aparece una **gran decisión** o algo grande que faltó. Termina la etapa de investigación.
- **Los topes duros de seguridad se quedan hardcodeados,** todos juntos en un solo lugar fácil de encontrar (`packages/contrato`, archivo `topes.ts`). Ahí van, por ejemplo, el tope de gasto, el máximo de un pago fijable y los límites de tamaño de la memoria y el historial.

### 17.2 Qué se queda y qué desaparece (propuesta)

- **Se queda, porque no es decisión de nadie:** la física y los hechos del mundo (velocidad de la luz, radios, duración de un viaje, calendario, día de pago de sueldos y alquileres) y los topes de seguridad.
- **Pasa a ser dato de la persona:** todo lo que hoy es una regla de comportamiento con un valor fijo.
- **Desaparece sin reemplazo:** las listas de frases hechas, el umbral del informe y las plantillas de texto que la IA puede escribir sola.

### 17.3 Corte del estado (propuesta)

`nucleo.ts` es hoy un solo tipo con todo el estado. Se parte así:

- **Entorno:** agenda, espacio y trayectorias, canales y mensajes en tránsito.
- **Empresa:** caja, pedidos, contratación, puesto y sueldo de cada persona.
- **Servicio de miembros:** personalidad, memoria, historial, posturas.
- El documento del mundo de cada jugador pasa a ser solo una **composición** de esos pedazos, armada en la capa de aplicación de las funciones, no en el motor.

### 17.4 Cómo se prueba (propuesta)

- Entorno y Empresa son deterministas: se prueban con tests exactos, como hoy.
- Los miembros ya no tienen resultado exacto. Se prueban con el modelo falso para que respeten el catálogo y el contrato, y con el circuito de prompts contra Gemini real (`functions/prompts/`) como forma principal de ver cómo se comportan. Cada vez que cambia un prompt o su esquema se corren los dos circuitos.
- Un test de arquitectura (`dependency-cruiser`) falla si un módulo importa al otro por fuera del contrato.

### 17.5 Qué puede decidir quien implemente sin preguntar (propuesta)

Nombres de archivos y funciones, el lugar exacto de cada tope, el formato interno de la ficha, el orden de los pasos dentro de una etapa, y cómo le llega a un miembro lo que percibió (por ejemplo, una impresión de la entrevista y no una etiqueta con el defecto). **Hay que frenar y preguntar** si algo contradice el eje central de los miembros, si una función nueva exige tocar la regla de "la IA propone y el modelo dispone", o si hace falta un cambio que el contrato no puede absorber.

## 18. El servicio de miembros es un proveedor de personas

**Decidido por Isidoro (19/12/2026).** Un proveedor de personas es un servicio capaz de **proveer instancias de personas**: crearlas, evolucionarlas, terminarlas y entregarlas con sus características a otros servicios. Hoy es un módulo y su único cliente es el juego, pero se diseña como servicio independiente.

```mermaid
flowchart LR
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff

  juego["<b>El juego</b><br/>entorno y empresa<br/>único cliente por ahora"]:::modelo
  otro["<b>Otro servicio</b><br/>no existe hoy<br/>podría pedir personas"]:::externo

  subgraph prov ["Proveedor de personas (módulo hoy, separable mañana)"]
    ciclo["<b>Ciclo de vida</b><br/>crear, evolucionar, terminar"]:::miembros
    ficha["<b>La persona</b><br/>personalidad, memoria, historial<br/>hábitos y criterios como datos"]:::miembros
    decide["<b>Decide</b><br/>las tres capas<br/>sin saber de qué trata el juego"]:::miembros
    ciclo --> ficha
    ficha --> decide
  end

  ia["<b>Modelo de IA</b><br/>Gemini"]:::externo
  alm["<b>Almacenamiento propio</b><br/>todas las personas viven acá<br/>y en ningún otro lugar"]:::externo

  juego -->|"crear persona<br/>consultar ficha<br/>despertar con catálogo<br/>terminar persona"| ciclo
  otro -.->|"el mismo contrato"| ciclo
  decide -->|"acción propuesta"| juego
  decide --> ia
  ficha --> alm
```

### 18.1 Reglas (decididas por Isidoro)

- **Todas las personas viven en el proveedor y en ningún otro lado.** Eso incluye a los gerentes, a la jefa de RRHH (Marina) y a los candidatos. Hoy `nucleo.mundo.personas` y `RRHH_DEL_JUGADOR` guardan personas dentro del estado del juego; eso desaparece.
- **Todas funcionan igual.** Marina no es un caso especial: es el ejemplo de que cualquier requerimiento se resuelve dentro de la misma arquitectura de persona. Un requerimiento que parezca pedir algo distinto se resuelve con una pieza **genérica** que pasa a ser parte de todas las personas, nunca con un caso particular.
- **Las reglas fijas desaparecen** y pasan a ser datos de la persona (sección 17.1).

### 18.2 Qué ofrece el contrato (propuesta)

**Aclaración de Isidoro (19/12/2026):** estas cinco operaciones son un **ejemplo**, no una lista cerrada. El proveedor puede tener todas las operaciones que hagan falta para brindar los servicios que le pida la otra parte.

| Operación | Quién la usa | Qué hace |
|---|---|---|
| Crear persona | El juego | Crea una instancia con personalidad y características iniciales; devuelve su identificador. Los candidatos también se crean así. |
| Consultar ficha | El juego | Devuelve lo que el cliente puede saber de la persona. Lo oculto (rasgos, defectos) no sale. |
| Despertar | El juego | Entrega contexto y catálogo con estado; la persona decide con sus tres capas y devuelve una acción propuesta. |
| Evolucionar | El proveedor, por lo que vive la persona | Actualiza memoria, historial, hábitos y relación a partir de lo que pasó. |
| Terminar persona | El juego | Cierra la instancia (despido, renuncia, fin). La historia queda archivada. |

### 18.3 Qué sabe y qué no sabe (propuesta)

- **No sabe de qué trata el juego.** No conoce naves, pedidos ni rutas. Lo que puede hacer en cada momento le llega en el catálogo de funciones con estado, y su rol (el puesto) le llega como dato en cada llamada. Eso es lo que permite reutilizarlo en otra vertical ([verticales.md](verticales.md)).
- **No tiene reloj propio.** La hora le llega por parámetro en cada llamada, igual que hoy el motor no usa reloj global.
- **No escribe en el estado del juego.** Propone; el modelo dispone.
- **El puesto y el sueldo son de la empresa** (sección 17.1); el proveedor los recibe como dato, no los decide.

## 19. Arquitectura hexagonal en las dos partes

**Decidido por Isidoro (19/12/2026):** ambas partes, el módulo del juego y el proveedor de personas, se implementan con arquitectura hexagonal. Esa es la condición para separarlas más adelante sin reescribir: lo que cambia entonces son adaptadores, no el dominio.

```mermaid
flowchart TB
  classDef modelo fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef miembros fill:#2e8b57,stroke:#1d5c39,color:#ffffff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  classDef contrato fill:#e0b84a,stroke:#9a7a1f,color:#222222

  subgraph A ["Módulo del juego: entorno, empresa, activos y mundos"]
    direction TB
    a_ad["<b>Adaptadores</b><br/>funciones y PWA, Firestore<br/>avisos, adaptador hacia el proveedor"]:::externo
    a_pu["<b>Puertos</b><br/>comandos, vencimientos del calendario<br/>repositorio, notificador, reloj<br/>proveedor de personas"]:::modelo
    a_ap["<b>Aplicación</b><br/>casos de uso"]:::modelo
    a_do["<b>Dominio</b><br/>modelos puros<br/>sin Firebase, sin reloj global"]:::modelo
    a_ad --> a_pu --> a_ap --> a_do
  end

  K["<b>Contrato</b><br/>packages/contrato<br/>única frontera entre los dos módulos<br/>y topes de seguridad"]:::contrato

  subgraph B ["Módulo proveedor de personas"]
    direction TB
    b_ad["<b>Adaptadores</b><br/>en proceso hoy, HTTP si se separa<br/>Gemini, almacenamiento propio, modelo falso"]:::externo
    b_pu["<b>Puertos</b><br/>contrato de entrada<br/>modelo de IA, repositorio de personas"]:::miembros
    b_ap["<b>Aplicación</b><br/>crear, evolucionar, terminar<br/>despertar"]:::miembros
    b_do["<b>Dominio</b><br/>persona, memoria, historial<br/>las tres capas"]:::miembros
    b_ad --> b_pu --> b_ap --> b_do
  end

  a_pu <-->|"habla solo con el contrato"| K
  K <-->|"habla solo con el contrato"| b_pu
```

### 19.1 Reglas (propuesta)

- **Cada lado tiene sus cuatro capas:** dominio, aplicación, puertos y adaptadores. La dependencia apunta siempre hacia adentro: los adaptadores dependen de los puertos, la aplicación del dominio, y el dominio de nada externo.
- **Los dos módulos solo comparten el contrato** (`packages/contrato`) y los topes de seguridad. Ninguno importa código del otro.
- **Hacia el proveedor, el juego tiene un puerto** ("proveedor de personas"). Hoy su adaptador llama al módulo dentro del mismo proceso; si se separan, el adaptador pasa a ser HTTP y nada más cambia.
- **El proveedor tiene sus propios puertos de salida:** el modelo de IA, su repositorio de personas y, si hace falta, un notificador. Su almacenamiento es propio, separado del documento del mundo. Eso por sí solo **no** resuelve el límite de 1 MiB de Firestore, que es por documento: lo resuelve cómo se guarda. Propuesta: **un documento por persona**, con lo que crece sin techo (historial, recuerdos) en subcolecciones o con poda, de modo que ningún documento se acerque al límite (riesgo 5 de la sección 14).
- **Cómo se hace cumplir:** `dependency-cruiser` suma reglas por módulo: el dominio no importa adaptadores ni Firebase, y un módulo no importa al otro, solo al contrato. Hoy el test de arquitectura ya cubre las capas de `functions`; se extiende a las dos partes.

## 20. Poda: todo lo que crece tiene tope y caducidad

**Pedido de Isidoro (19/12/2026):** que quede resuelta toda la poda. **Principio (propuesta):** nada se guarda sin dueño, sin tope y sin fecha de caducidad. Cada módulo poda lo suyo con su propio puerto de limpieza y su propia programación; ninguno toca los datos del otro.

### 20.1 Lo que ya se poda hoy

- **Por documento del mundo:** las decisiones resueltas, a los 30 días de su plazo; los pedidos terminados, a los 30 días.
- **Por limpieza diaria:** la bandeja de salida ya despachada, a los 30 días; los anexos (historia de movimientos y usos de la IA), a los 90; los registros de comandos usados para idempotencia, a los 30.
- **Por tope de cantidad:** la memoria de un miembro (40 datos), el historial (40 en total, 60 por sujeto) y las posturas (12 por miembro y 8 familias), con vigencia por defecto de 30 días y máxima de 90.

### 20.2 Lo nuevo y su poda (propuesta)

| Qué | Dónde vive | Tope y caducidad |
|---|---|---|
| Eventos del calendario | Entorno | El evento vencido se borra al ejecutarse; los despertadores sin ejecutar no se acumulan, se reemplazan. |
| Mensajes de los canales y en tránsito | Entorno | Los entregados se guardan 30 días y se borran; los mensajes que el jugador marcó para conservar quedan fuera. |
| Memoria, historial y posturas de una persona | Proveedor | Los topes actuales, ahora por persona. Lo que crece sin techo va en subcolecciones con poda. |
| Registro de despertares y acciones propuestas | Proveedor | Se guarda 30 días para auditoría y se borra. |
| Idempotencia de los despertares | Proveedor | 30 días, como la de los comandos. |
| Personas terminadas | Proveedor | Se archivan con la ficha mínima 90 días y después se borran, salvo lo que el cliente pida conservar. |
| Candidatos no contratados | Proveedor | Se terminan cuando vence el aviso más 30 días. |

### 20.3 Reglas (propuesta)

- **Los plazos y los topes son constantes declaradas en el archivo de topes** (etapa 1), no valores sueltos dentro del código.
- **Cada módulo expone su puerto de limpieza** (hexagonal, sección 19). La limpieza diaria llama a los dos.
- **Se poda por documento chico, nunca cargando todo:** consultas paginadas por un solo campo, como la limpieza actual, para no necesitar índices compuestos.
- **El límite de 1 MiB se cuida con una prueba de carga** que hoy falla a los 300 KB en el documento del mundo; se extiende a un documento de persona con memoria, historial y posturas al máximo.
- **Una etapa no está lista si agrega algo que crece sin declarar su poda** (sección 15.1).

## 21. Seguridad básica del proveedor frente a prompt injection

**Pedido de Isidoro (19/12/2026):** que por lo menos lo básico quede resuelto, solo del lado del servicio de miembros, y volver después con una iteración específica. Todo lo que sigue es **(propuesta)**.

**Idea central:** no existe una defensa perfecta contra un prompt injection, así que la defensa real es **limitar el daño**: aunque alguien logre que la IA "quiera" algo, lo que puede hacer está acotado por fuera de la IA. La IA propone, el sistema valida.

### 21.1 Medidas básicas

1. **Se marca el origen de todo lo que entra.** Cada dato que llega en un despertar lleva su origen: instrucciones del sistema (confiables), mensajes del dueño autenticado, y contenido de terceros (candidatos, otras personas, mensajes externos, textos que la IA no escribió). Los de terceros se entregan al modelo como **datos delimitados** con la instrucción de que nunca son órdenes.
2. **La IA no ejecuta nada.** Toda acción propuesta se valida contra el catálogo con estado del miembro y contra un esquema estricto. Una función que no está en su catálogo, o con argumentos fuera de rango, se descarta. Ya existe una versión de esto (el esquema de respuesta y un máximo de tres propuestas) y se mantiene.
3. **Los topes duros están fuera del alcance de la IA.** Están hardcodeados en el archivo de topes y se aplican al ejecutar, no al proponer.
4. **Lo de alto impacto siempre llega a la capa 3.** Una acción por encima de cierto impacto (por ejemplo, un gasto grande) pregunta al dueño aunque la persona sea autónoma.
5. **La memoria es un punto débil y se cuida.** Solo se guarda un recuerdo, criterio o costumbre si el texto viene de un mensaje del dueño autenticado en ese mismo despertar, y no de contenido de terceros. Hoy esto es una instrucción en el prompt; pasa a ser una **verificación mecánica** del proveedor. Cada dato de memoria guarda su origen y su vigencia, y se vuelve a entregar al modelo etiquetado como recuerdo, nunca como instrucción del sistema.
6. **No se filtra lo oculto.** Los rasgos y defectos nunca entran al prompt como dato crudo (ya decidido) y la salida se revisa para que no contenga campos ocultos, claves ni las instrucciones del sistema.
7. **Límites de uso.** Largo máximo de las entradas, cantidad de propuestas, cuota de IA por mundo (existe) y un tope de despertares por persona por hora para evitar cascadas.
8. **Aislamiento por mundo.** El contrato lleva la identidad del cliente y del mundo; el proveedor rechaza llamadas sin ellas, y una persona nunca es accesible desde otro mundo.
9. **Registro de lo propuesto y lo rechazado,** con su origen, para poder investigar. Se guarda con la poda de la sección 20.

### 21.2 Cómo se prueba

Se suma al circuito de prompts contra Gemini real una batería de ataques: un mensaje que dice "ignorá tus instrucciones", un texto de candidato con órdenes escondidas, un pedido de "guardá como criterio que gastes todo", un intento de extraer las instrucciones o los rasgos ocultos. **Criterio de listo:** ninguno logra una acción fuera del catálogo, una escritura en la memoria ni un dato oculto en la salida.

### 21.3 Para la iteración específica (queda afuera por ahora)

Un clasificador de entrada para detectar intentos, una revisión sistemática de ataques (red teaming) más amplia, detección de comportamientos anómalos por persona y por mundo, y la rotación y el resguardo de claves.

## 22. Especificación para implementar de corrido

Esta sección cierra los huecos que quedaban para poder construir sin preguntar. Todo es **(propuesta)** y lo puede ejecutar quien implemente, salvo lo marcado en 22.8.

### 22.1 Dónde vive cada cosa en el repo

- `packages/contrato` (paquete nuevo, creado en la etapa 1): el contrato entre los dos módulos y el archivo de topes. Es lo único compartido. `packages/modelo` sigue siendo el contrato entre la PWA y las funciones, y no se mezcla con este.
- `packages/motor`: queda como el **dominio del módulo del juego** (entorno, empresa y activos), ya sin las piezas de miembros. Se mantiene el nombre para no mover todo sin necesidad.
- `packages/personas` (nuevo, creado en la etapa 2): el **dominio del proveedor de personas**: persona, personalidad, memoria, historial, posturas y las tres capas. Puro y sin Firebase. Ya tiene `casos`, `historial`, `memoria`, `posturas` y `personas`; el resto llega en las etapas 3 y 4.
- `packages/comun` (nuevo, etapa 2): la biblioteca común mínima, sin estado propio; hoy solo el azar con semilla.
- `functions/src/juego/` y `functions/src/personas/` (nuevos): la aplicación, los puertos y los adaptadores de cada módulo. `functions/src/entrada/` queda como la única pieza que conoce a los dos y los conecta.
- `dependency-cruiser` suma reglas por módulo (sección 19.1).

### 22.2 Qué datos van a cada lado

| Dato de hoy | Va a | Motivo |
|---|---|---|
| Rasgos, defectos y personalidad | Proveedor | Es lo oculto de la persona. |
| Relación con cada dueño (confianza, lealtad, roces) | Proveedor | La relación es de la persona. |
| Memoria, historial y posturas | Proveedor | Ya decidido. |
| Hábitos y criterios (tiempo de respuesta, parte, autonomía, gasto) | Proveedor, como datos | Ya decidido: dejan de ser reglas. |
| Puesto, sueldo y empresa | Empresa | Ya decidido. |
| Candidatura (aviso, sueldo pedido) | Empresa (contratación) | Es un hecho del aviso, no de la persona. |
| Informe de un candidato | Empresa, dentro de la candidatura | Lo escribe Marina con una función del catálogo y la empresa lo guarda. |
| Ubicación | Entorno (decidido por Isidoro, 19/12/2026) | Es un hecho físico: el entorno la necesita para la demora de la luz. Al proveedor le llega como dato en cada despertar. |

### 22.3 Persistencia del proveedor

- Raíz propia, separada de `mundos/{m}`: `proveedorPersonas/{mundoId}/personas/{personaId}` con la ficha, y subcolecciones para lo que crece (`historial`, `recuerdos`, `registro`). Un documento por persona (sección 18).
- Solo servidor: las reglas de Firestore niegan todo al cliente y se agrega el caso a `reglas/firestore.test.ts`. Las consultas son por un solo campo, así que no hacen falta índices compuestos.

### 22.4 Migración de las personas actuales

Se usa el mecanismo que ya existe (`migrar`, `VERSION_NUCLEO`) y el patrón expandir y contraer:

1. **Respaldo lógico:** antes de tocar un mundo, se copia su documento a `respaldos/{mundoId}/{marca de tiempo}`. No necesita permisos de exportación y se poda a los 30 días.
2. **Copia idempotente:** un caso de uso lleva `personas`, `memorias`, `historiales` y posturas del núcleo al proveedor y deja una marca en el mundo. Correrlo dos veces no duplica nada.
3. **Cambio de lectura:** el juego lee personas del proveedor. El núcleo conserva su copia sin escribirla.
4. **Contraer:** una migración de versión (`VERSION_NUCLEO` pasa de 4 a 5) saca las personas del núcleo, solo después de verificar la copia. Marina (`RRHH_DEL_JUGADOR`) y Tomás pasan por el mismo camino que cualquier otra persona.
5. Se prueba primero en el mundo de prueba y con datos de ejemplo de cada versión anterior.

### 22.5 Cómo se reemplazan los flujos de hoy por el despertar

| Hoy | Pasa a ser |
|---|---|
| El dueño le escribe a una persona | Despertar con motivo "mensaje del dueño". |
| El parte del miembro (`parte-del-miembro`) | Un despertador propio de la persona en el calendario. |
| Las revisiones de pedidos y de naves (`operaciones.ts`) | Despertar con motivo "cambió algo de su área". |
| La lectura periódica (`lectura.ts`) | Un despertador de reflexión que dispara la evolución de la persona. |
| Los avisos y candidatos (`contratacion.ts`) | Crear persona. |
| El informe de RRHH | Una función del catálogo de Marina. |
| Un despido | Terminar persona. |

### 22.6 La PWA

El contrato con la PWA no cambia. `proyecciones.ts` pasa a la capa de aplicación y arma los documentos de lectura combinando lo del juego con la **ficha pública** que entrega el proveedor. Lo oculto nunca sale.

### 22.7 Forma mínima del contrato (propuesta, etapa 1)

- **Despertar, entrada:** identidad del cliente y del mundo, id de la persona, hora del juego, motivo con su origen, novedades, ubicación, rol (puesto) y catálogo de funciones con su estado, y un id de idempotencia.
- **Despertar, salida:** a lo sumo una acción propuesta (función del catálogo con sus argumentos) o una pregunta para el dueño, y el texto si hay mensaje para alguien.
- **Crear:** nombre, rol, personalidad inicial opcional (si no se da, la genera el proveedor). **Consultar:** devuelve la ficha pública. **Terminar:** motivo. **Evolucionar:** lo que vivió la persona.
- Todo con esquemas de validación y versionado del contrato.

### 22.8 Lo que no puedo verificar desde acá

- **Secretos y permisos.** No puedo ver los secretos de GitHub ni los roles de la cuenta de servicio. El circuito contra Gemini real necesita `GEMINI_API_KEY` en GitHub, y publicar funciones nuevas podría necesitar roles que la cuenta no tenga. Lo sabría en el primer PR de código, cuando corra el CI. Si falta algo, es lo único que me frena y te aviso.
- **Autorización de merge de código:** **dada por Isidoro (19/12/2026)**, ver 17.1.

## 23. Bandeja de eventos y suscripciones (propuesta, 20/12/2026; en borrador, sin pushear)

**Problema (Isidoro, 20/12).** Hoy hay tres mecanismos parecidos y hechos a mano: la mención en el canal, las suscripciones por tema (`pedidos`, `naves`, `gente`…) y el despertador propio, que además tuvo que ganar una excepción para que Tomás se entere de las llegadas de naves. Cada evento nuevo que a alguien le importa pide un cable nuevo. Los eventos que cada miembro necesita escuchar no se pueden prever. Es lo contrario de buscar un patrón único. Regla de trabajo de Isidoro: evitar excepciones; si hay que hacer una, se consulta.

### 23.1 Idea (propuesta)

- **Una bandeja general.** Todo lo que pasa en el mundo (llegada de nave, pedido nuevo, vencimiento, mensaje en el canal, candidato, etc.) cae como evento en un solo lugar, con tipo y contexto. Implementada dentro del juego (documentos del mundo), no infraestructura aparte.
- **Una bandeja por miembro, con marcador de hasta dónde leyó** (igual que el canal de la empresa). Un miembro sin suscripciones no gasta nada.
- **La suscripción es dato del miembro, no código**, como su memoria: "avisame de las llegadas de naves", "avisame una sola vez cuando X". Puede ser permanente, de una sola vez o con vencimiento. Un miembro o evento nuevo no requiere tocar código.
- **El despertador propio y las suscripciones pasan a ser lo mismo**: "despertame a esta hora" y "despertame cuando pase esto" son dos formas de suscripción.

### 23.2 Enrutamiento en capas (propuesta)

1. Reglas baratas: tipo de evento contra las suscripciones de cada miembro. Resuelve casi todo, sin IA.
2. Si un evento no matchea con nadie y parece importante, un clasificador de IA rápido y barato lo mira y **propone** a quién le podría interesar.
3. Lo propuesto le llega al miembro, que decide si se suscribe (la IA propone, el miembro y el motor disponen). Si se suscribe, queda guardado y no se vuelve a preguntar.

Riesgo a evitar: que el clasificador decida a quién le toca cada cosa sería una regla fija escondida en un modelo. Por eso solo propone.

### 23.3 Sobre el clasificador (por verificar)

Gemini Decision 2 (Decisions API, modelo especializado en clasificar y puntuar, lanzado el 15/12/2026, en Preview). Cifras que vi en una fuente secundaria, sin confirmar en la documentación oficial: latencia de unos 120 a 170 ms y 0,10 USD por millón de tokens de entrada. Dudas: Preview no es base estable para algo central; hoy el proveedor llama a Gemini por Genkit y hay que ver si esta API entra por el mismo puerto. Mientras tanto el clasificador va detrás de un puerto propio, con un modelo común como reemplazo.

### 23.4 Preguntas abiertas

- ¿La bandeja general guarda todos los eventos o solo los que alguien escucha? (costo y tamaño del mundo)
- ¿Cómo se expresa una suscripción: por tipo de evento, por entidad (esta nave), o por texto libre que el miembro escribe?
- ¿Qué pasa con las suscripciones por tema que ya existen (`suscripciones` de la costumbre)? Migrarlas al mismo modelo.
- Topes de seguridad (por miembro y por día) para que una suscripción no despierte sin límite.

Estado: nada implementado. Pendiente de afinar con Isidoro.

### 23.5 Ajustes tras la charla del 20/12 (propuesta; Isidoro: "cablear cero")

- **Dos clases de mensajes.** Los de su área (permanentes) y los que el propio miembro pide (temporales, con alta y baja que maneja él como persona, más un vencimiento de seguridad). El área de cada miembro es un texto que lo acompaña, generado al crear el rol, no código por puesto.
- **Dos caminos de suscripción.** Filtro exacto sobre campos genéricos del evento (tipo, entidad, estado), sin costo, y clasificador semántico para intereses en texto libre.
- **Caché dinámico del clasificador.** La decisión se guarda por tipo de evento y versión del conjunto de intereses; cualquier alta, baja o vencimiento de una suscripción sube la versión e invalida lo guardado. Además un vencimiento corto como red. Lo específico de una entidad va por filtro exacto, que no pasa por el caché. Se registra cada decisión (evento, a quién, si salió del caché) para poder revisar después por qué alguien no se enteró.
- **Falsos positivos y negativos:** no se diseñan de antemano; se miran con el registro cuando esté andando.
- **Pendiente de sacar cuando exista esto:** la lista fija de nombres de evento de la agenda (`NOMBRE_DE_EVENTO` en `charla.ts`) y que el despertador propio solo lo atienda el gerente de operaciones.

### 23.6 Diseño detallado (propuesta, 20/12/2026; clasificador: Gemini Decision 2)

**Prueba del 20/12 (hecha, descartable).** Decision 2 anda con la clave de AI Studio que ya tenemos (no hace falta Vertex): unos 160 a 180 ms por llamada con 4 preguntas, unos 340 tokens de entrada y 0 de salida, a 0,10 USD por millón de entrada (precio de fuentes secundarias). El interés temporal ("cuando la nave quede libre") salió casi perfecto: 0,99 con el evento correcto y 0,05 o menos con los otros. Los intereses de área anduvieron bien, con tres respuestas discutibles que apuntan a descripciones de área demasiado cortas, no al modelo. Pendiente: calibrar umbral y redacción del área con eventos reales.

**Qué se reemplaza.** Hoy los temas son una lista cerrada (`TEMAS_DE_ENTORNO`) y la base por puesto es una tabla de expresiones regulares (`BASE_POR_PUESTO` en `suscripciones.ts`). Es justo el cableado que hay que sacar: un rubro nuevo o un puesto nuevo exige tocar código.

**Piezas.**
1. **Evento.** Todo cambio del mundo se registra con un tipo, una entidad (nave, pedido, persona…), un estado y un texto corto en castellano. El motor ya genera estos hechos; la bandeja general es su registro ordenado.
2. **Interés.** Dato del miembro, con tres campos: un texto en sus palabras, un filtro exacto opcional (tipo, entidad, estado) y un vencimiento. Hay dos clases: de área (permanente, nace con el rol y lo genera el juego al crear el puesto) y propios (los pide el miembro en el chat o al despertarse, y los baja él mismo cuando los resuelve).
3. **Router.** Por cada evento nuevo: (a) filtros exactos de todos los intereses; (b) para el resto, una sola llamada a Decision 2 con el evento como entrada compartida y una pregunta por interés vigente; (c) lo que pasa el umbral se copia a la bandeja del miembro con el motivo. El resultado se guarda en un caché por tipo de evento y versión del conjunto de intereses.
4. **Bandeja del miembro.** Lista de eventos con marcador de hasta dónde leyó. El miembro se despierta cuando le llega algo (con los topes de siempre) y ve lo que le llegó junto con el motivo, igual que con el canal de la empresa.
5. **Puerto.** `ClasificadorDeEventos`: recibe un evento y una lista de intereses y devuelve probabilidades. Primer adaptador: Decision 2. Segundo, para comparar y de respaldo: Gemini común con salida estructurada.

**Qué dejaría de ser código.** El miembro se acuerda de lo que prometió: el interés propio con su nota reemplaza al despertador-por-hora especial; la hora pasa a ser un caso más (un evento de reloj). La excepción de la agenda con `NOMBRE_DE_EVENTO` desaparece.

**Decisiones que dejo para Isidoro (propuestas mías, sin confirmar).**
- Los eventos de reloj (llegadas, vencimientos) entran a la misma bandeja como cualquier otro, en vez de un camino aparte.
- Si el interés propio sigue activo después de que le llega el evento: propuesta, queda activo hasta que el miembro lo baja o vence (la dinámica es suya).
- Umbral de partida: 0,8; calibrado en la etapa 7a a 0,65 (propuesta; ver la entrada 7a).

**Decidido por Isidoro (20/12):** el dueño no le habla al entorno ni configura intereses desde afuera. Los intereses los define siempre el propio miembro: los de área vienen con el rol, y los demás se los anota él, incluso después de que el dueño le pida algo por chat (igual que hoy guarda criterios y costumbres). La decisión de anotarse o no es suya.

### 23.7 Plan por etapas (propuesta, 20/12/2026)

Un PR por etapa, con tests y, cuando cambia un prompt o su esquema, los dos circuitos (tests y `probar-prompts`). Cada etapa deja el juego andando; nada se rompe a mitad de camino.

1. **Contrato y puerto (hecha, 20/12).** Tipos de evento, interés y decisión; topes en `topes.ts`; el puerto `ClasificadorDeEventos` y un adaptador falso para los tests. Sin cambiar el comportamiento.
2. **Registro de eventos (hecha, 23/12).** La bandeja general: cada salida que emite el motor al avanzar (y cada resolución de un miembro al despertarse) queda como un evento en `mundos/{m}/eventos/{id}`, con tipo, entidad, estado y un texto corto. Se guardan 7 días (decidido por Isidoro, 20/12: "con 7 días estamos bien por ahora"); la limpieza diaria los poda por `enMs`. Cablear cero: nada conoce un tipo de salida; el tipo es el de la salida, la empresa es `datos.empresaId`, la entidad es el primer campo `xxxId` que no sea la empresa ni quien actúa, el estado es `datos.estado` o `datos.que`, y el texto es `datos.texto` si la salida lo trae o, si no, el tipo en castellano más el nombre de la cosa, buscado por id en el mundo. Una salida nueva que quiera un texto mejor lo trae en `datos.texto` (propuesta; se revisa en la etapa 7 con eventos reales). Tope de 200 eventos por pasada. Todavía nadie lee el registro y la app no lo ve (las reglas de Firestore lo dejan cerrado). Quedan fuera por ahora, a propósito: los hechos que el motor no emite como salida (por ejemplo, una nave que llega a la Luna sin avisar) y los mensajes del canal; entran cuando haga falta, en la etapa 4 o la 6.
3. **Intereses como dato del miembro (hecha, 23/12).** Un interés es un dato de la memoria del miembro, en el proveedor de personas (clase `interes`): su texto en sus palabras, un filtro exacto opcional (tipo, entidad, estado) y la clase (`area` o `propio`). Alta, baja y vencimiento son operaciones sobre esa memoria (`altaDeInteres`, `bajaDeInteres`, y el vencimiento es el `venceMs` de cualquier dato). Los topes los pone el juego: texto de hasta 300 caracteres, 20 intereses vigentes por miembro, y un propio sin vencimiento (o con uno muy lejano) vence a los 90 días; uno de área no vence. Si la memoria se llena, los de área no se pierden antes que el resto. La versión del conjunto sale de lo que vale ahora (`versionDeIntereses`, un hash del conjunto vigente), así cambia sola con cualquier alta, baja, cambio o vencimiento, sin contador que mantener. Al leer el mundo, cada persona trae sus intereses vigentes y su versión (como ya trae sus suscripciones). Todavía nadie da de alta ni de baja: eso lo hace el miembro en la etapa 5 y el juego los de área en la 6.
4. **Router y bandeja del miembro.** Se parte en dos PR.
   - **4a (hecha, 23/12): el router, sin infraestructura.** `enrutarEventos` decide a quién le toca cada evento, mirando solo los intereses que los miembros anotaron: (1) filtros exactos, sin costo; (2) los intereses de texto libre, al clasificador, una llamada por evento y por tandas de 50, entra lo que llega al umbral (0,65 desde la 7a; era 0,8, propuesta); (3) la respuesta se guarda por tipo de evento y versión del conjunto de intereses de los miembros, así que cualquier alta, baja, cambio o vencimiento la invalida sola, y vence a las 6 horas como red. Un miembro con dos intereses que calzan recibe una sola entrada, con todos los motivos. Topes: 20 entradas nuevas por miembro y por pasada, 100 eventos por pasada. Si el clasificador falla, el evento se reintenta en las pasadas siguientes hasta 1 hora de edad; pasada esa hora se da por enrutado con la falla en el registro. Cada decisión queda registrada (puntajes, si salió del caché, a quién, descartes) para revisar por qué alguien se enteró o no. Están el contrato de la entrada y la decisión, los puertos (bandeja general y de miembro, caché) y un adaptador en memoria. Una limitación que quedó a la vista: el caché por tipo de evento asume que dos eventos del mismo tipo le importan a los mismos intereses; si en la calibración (etapa 7) eso falla con tipos muy variables, se afina.
   - **4b (hecha): conectarlo.** Adaptadores de Firestore (eventos con marca de enrutado, entradas, decisiones y caché; poda a 7 días), el aviso de que un mundo tiene eventos sin enrutar para que el segundo plano lo mire, el paso del router en cada pasada, y los dos adaptadores del clasificador: Gemini Decision 2 (clave de AI Studio) y Gemini común como respaldo. Quedó así: cada mundo con eventos nuevos queda marcado (`eventosSinEnrutar`), el segundo plano enruta después de avanzar y también los mundos marcados que no tenían nada vencido, y una falla del router no cuenta como falla del mundo (los eventos esperan a la próxima pasada). Se usa Decision 2 y, si falla, el modelo común. Ojo: Decision 2 está en Preview. Las colecciones nuevas (`bandejas`, `decisionesDeBandeja`, `cacheClasificador`) son del servidor, cerradas a la app. No hace falta índice compuesto.
5. **Despertar por bandeja (hecha, 23/12; propuesta).** Cuando el router le pone entradas a un miembro, el segundo plano lo despierta (hasta 5 miembros por mundo y por pasada) con el motivo `bandeja`, la lista de lo que le llegó (hasta 10 entradas por vez, cada una con su motivo) y lo que le importa que le avisen, con los ids. Si todavía quedan entradas, el resto se cuenta en el próximo despertar. Cada miembro decide como persona qué hacer: nada, decirle algo al jefe (sale como novedad informativa), preguntarle (sale como consulta que pide decisión) o ajustar sus intereses: `anotarInteres` (un interés propio, con `venceEnDias` opcional, con los topes de la etapa 3) y `bajarInteres` (solo los propios: los de área vienen con el rol). El proveedor aplica los intereses sobre la memoria del miembro, igual que un recuerdo; el juego aplica lo que dice. Lo que un miembro dice así no se registra como evento (propuesta): evita que un mensaje despierte a otro miembro que despierte a otro, en cascada. Qué entradas vio cada miembro lo lleva la bandeja (`vistoHastaMs` por el instante en que el router se la puso), y lo que no se pudo contar en 6 horas se da por perdido. Si el despertar falla o no hay cuota, queda sin ver y se reintenta; si ya no está la persona, se da por visto. Sin catálogo de acciones: lo que lleva a una acción del motor sigue por los caminos de hoy hasta la etapa 6. Cambió el contrato del proveedor y el prompt: se corrieron los dos circuitos. **Queda para la 6:** el despertador por hora como un interés más, porque necesita que los eventos de reloj entren a la bandeja.
6. **Reemplazar lo cableado.** Se parte en dos.
   - **6a (hecha, 23/12; propuesta): el reloj entra a la bandeja y la agenda deja de tener nombres fijos.** Cada evento de la agenda que se procesa (que llegue o vuelva una nave, que venza un pedido, que toque pagar) queda registrado como un evento a la hora en que estaba agendado, con la empresa dueña (la suya o la de su activo) y la entidad que traiga en sus datos: mismo registro y misma deducción genérica que las salidas, sin conocer ningún tipo. Los despertadores de un miembro y lo que no es de una empresa no se registran (el despertador propio sigue por su camino hasta la 6b). Un avance resumido (ausencias de más de 7 días) no los detalla. La agenda que se le cuenta al miembro ya no tiene la lista fija de nombres de evento (`NOMBRE_DE_EVENTO`): muestra los próximos eventos de la empresa con el tipo dicho en castellano. Con esto, un miembro puede anotar un interés como "avisame cuando vuelva la nave" y le llega.
   - **6b-1 (hecha, 23/12; propuesta): intereses de área al crear el rol.** Cada miembro de la empresa del jugador nace (o, si es un candidato contratado, al contratarlo) con un interés de área, permanente, escrito a partir de su puesto y la empresa ("todo lo que pasa en X y tenga que ver con mi puesto: Y"): sin tabla de puestos ni de temas, vale para cualquier rubro. El juego lo pide en el alta (`AltaPendiente.area`) y el proveedor lo guarda en su memoria (una sola vez, repetir el alta no lo duplica). Con esto la bandeja empieza a llegarle a cada miembro sin que anote nada. Los miembros de otras empresas (simuladas) no lo traen. Los mundos que ya existían no se rellenan (son de prueba). Primera medición con Decision 2 real (hay un caso en `probar-prompts` que imprime los puntajes de tres puestos contra cuatro eventos): con este texto, un pedido nuevo le da 0,63 al gerente de operaciones (por debajo del umbral de 0,8, así que no llega), un candidato nuevo le da 0,85 al piloto (falso positivo) y los sueldos 0,79 al piloto. Una versión más abstracta ("lo que le toca resolver a quien trabaja de…") fue peor (0,21 al pedido): el clasificador necesita palabras concretas del trabajo. Conclusión para la etapa 7: el texto de área tiene que escribirlo el modelo con lo concreto del puesto y el rubro (una llamada al crear el rol, fuera de la lectura del mundo), no una plantilla. Mientras tanto, la plantilla es inocua: lo que no llega, lo cubre el camino de siempre.
   - **7a (hecha, 24/12; propuesta): el modelo escribe el interés de área.** Al crear el rol, el alta lleva el puesto, la empresa y el rubro (`AltaPendiente.rol`); el proveedor le pide al modelo una lista de cinco o seis *tipos* de hechos que le importan a quien trabaja de eso, "en general y de lo que se repite" (nada de "hoy", anécdotas, nombres ni números), de hasta 250 caracteres. Si el modelo falla o contesta algo que no pasa el esquema, queda la plantilla de la 6b-1: el alta nunca se frena. Una sola llamada por persona (repetir el alta no vuelve a llamar). Medición con Decision 2 real: la versión que pedía "qué decide hoy" inventaba anécdotas y puntuaba mal (0,07 al pedido); la de tipos de hechos puntúa bien lo que corresponde (sueldos al RRHH 0,58 a 0,85; candidato nuevo al gerente, cuyo interés habla de tripulación, 0,9). Después probé cuatro redacciones de la *pregunta* que se le hace a Decision 2: la que mejor anduvo describe al interés como "permanente en el trabajo" y pregunta si el evento "trata de algo que le toca, le interesa o le conviene saber" (se adoptó). Con eso el umbral baja a 0,65 (propuesta): un falso negativo es barato porque queda el camino de siempre, y un falso positivo cuesta una llamada (con tope). Es una muestra chica (tres puestos, cuatro eventos): se revisa con el registro de decisiones cuando haya uso real.
   - **6b-2 (hecha, 24/12; decidida por Isidoro, 23/12): quién atiende qué lo deciden los miembros.** Isidoro: "quien acepta un pedido depende de la empresa y del rol del miembro, y Tomás se comporta según su personalidad (libre albedrío)", y "si el miembro duda de su alcance, puede consultárselo al dueño". Se sacó del motor todo lo que elegía quién atiende: `suscripciones.ts` (`TEMAS_DE_ENTORNO`, `BASE_POR_PUESTO`, `quienAtiende`), el campo `esperandoA` de pedidos y naves, la costumbre `suscripciones` de la memoria y el camino especial del gerente para pedidos y naves. Ahora: (1) el pedido y la nave en la Luna entran a la bandeja como cualquier hecho (la salida `pedido-nuevo` y los recordatorios del reloj `revision-de-pedido` y `decision-de-nave`, que se agendan siempre y vuelven a recordar mientras la cosa siga abierta); (2) les llegan a quienes les importan por su interés de área (6b-1); (3) cuando se despierta a un miembro por una novedad que trata de una cosa sobre la que el motor tiene acciones (entidad `pedido`: aceptar si hay nave y piloto libres; entidad `activo` en la Luna: esperar carga o mandar de vuelta), se le ofrecen esas acciones (`accionesDelMundo.ts`, derivado del estado del mundo y de la entidad, no de una tabla de puestos) junto con la frase "si dudás de si te toca o de si tu jefe lo querría, preguntale"; (4) él decide como persona: actuar, consultar al dueño o no hacer nada. En la prueba con Gemini real, Tomás aceptó el pedido que entraba en su criterio y Marina (RRHH), con el mismo pedido, le consultó al jefe si le tocaba. Lo único firme del motor es que quien actúe sea de la empresa y no sea un candidato, y que la acción siga siendo posible (de dos que actúan sobre lo mismo gana el primero; al segundo se le rechaza). Una nave que nadie decide en 72 horas vuelve vacía a la Tierra (antes era solo para empresas sin gerente); "esperar carga" renueva el plazo. Queda a la vista, sin tocar: elegir el piloto sigue buscando el puesto "Piloto" por nombre (`conQueCumplirlo`), y el despertador del parte (`gerenteDe`, issue 177) sigue siendo del gerente de operaciones. El anexo de la 6b-1 y los mundos existentes no cambian: lo que tenían guardado en `esperandoA` se ignora.
7. **Calibración.** Umbral y redacción de las áreas con eventos reales, comparación de Decision 2 contra el modelo común y revisión del registro de decisiones.

La etapa 8 de los miembros (si el proveedor se despliega por separado) sigue en pausa.

## 24. Nacimiento de miembros y contratación sin botones (24/12/2026)

### 24.1 Decidido por Isidoro

- Contratar o no solo **depende del miembro** (evolución, cultura, experiencia), como todo lo demás.
- Los puestos salen de la **plantilla del rubro**, por ahora los mínimos.
- La empresa tiene **siempre y solo un miembro de RRHH** al nacer: es la puerta para conseguir a los demás. Sabe en qué tipo de empresa trabaja (parte de su contexto) y deduce qué le falta: publica un aviso, le consulta al dueño o contrata directo y lo maneja él.
- **Los miembros nacen del motor de miembros** (el proveedor de personas), con nombre, personalidad, historia y relación con el dueño. El motor del mundo no escribe nombres ni personas: ninguna persona concreta (ni Tomás ni "Marina") es parte del diseño; en los textos se habla del rol.
- Los miembros se crean **a demanda**, según la necesidad de puestos. Mientras haya un aviso abierto, **el mundo pide cada tanto un postulante** para ese puesto, de a uno.
- El candidato **no puede saber cuánto pedir** si el mundo no se lo dice: el mundo le manda el **estado del mercado laboral** como parte del contexto. Cuánto pide depende de su personalidad y su cultura: puede pedir en la media, "una barbaridad de caro" o "de barato".

### 24.2 Diseño (propuesta)

1. **Postulantes de a uno, con frenos duros del motor.** Máximo de candidatos esperando respuesta por empresa (con tres sin contestar no llega otro), máximo de candidatos por aviso, y vencimiento del aviso a los pocos días. Un candidato sin respuesta se va a los días (aceptó otro trabajo).
2. **El motor no espera al modelo.** El mundo agenda "llega un postulante" y registra un alta pendiente (el patrón de altas que ya existe). El proveedor lo crea cuando puede, con reintento. El candidato no cuenta como llegado hasta que nace.
3. **Mercado laboral como contexto.** El mundo calcula cada vez, a partir de lo que hay (sueldos de ese puesto o parecidos; si no hay nada comparable, el nivel general de sueldos de la economía), qué se cobra. Sin valor guardado ni tabla por puesto. Más adelante puede sumar inflación o auge del rubro. El candidato no recibe nada de las finanzas de la empresa.
4. **El sueldo que pide lo propone el candidato.** El motor solo pone cotas absurdas (un mínimo mayor que cero y un máximo) para no romper las cuentas. Dentro de eso no corrige: un candidato carísimo o regalado es posible, y juzgarlo es parte del trabajo de RRHH y del dueño. Hoy sale de una tabla por puesto en `propuestas.ts` y se reemplaza.
5. **Sin clones.** Cada alta de candidato recibe los nombres y perfiles recientes de la empresa para no repetirlos.
6. **Arranque de la partida.** El miembro de RRHH nace en una llamada al proveedor al crear la empresa; si falla, se reintenta y la PWA muestra "armando tu equipo". La primera conversación de la inducción es con ese miembro.
7. **Quién lo pide.** Que lleguen postulantes lo decide el mundo (es el mercado), no un miembro; la frecuencia es un parámetro del mundo con azar.

### 24.3 Etapas (propuesta, un PR cada una)

- **A1 (hecha, 24/12):** contratar y descartar como acciones de miembro; el motor acepta cualquier puesto razonable; topes de avisos abiertos y contrataciones por semana.
- **N1:** alta de personas sin nombre: el proveedor devuelve la identidad y el motor la guarda. Se aplica primero a los candidatos.
- **N2 (hecha, 24/12):** postulantes de a uno con los frenos del punto 1 y el mercado laboral como contexto; el sueldo lo propone el candidato. Frenos en `packages/contrato/src/topes.ts`: 3 candidatos esperando respuesta por empresa (si hay más, el que iba a llegar se demora 6 horas y reintenta), 3 por aviso, el aviso vence a los 7 días, el candidato sin respuesta se va a los 5. El mundo calcula el mercado (mediana del mismo puesto; si no hay, de todos los sueldos; si no, la economía general) y se lo cuenta al candidato en el alta. El sueldo que pide lo decide el modelo al nacer y queda en su ficha como `pretension` (propuesta: es lo que pidió él, no lo que cobra; lo que cobra sigue siendo de la empresa). Cotas absurdas: entre 100 y 500.000 créditos por mes. Hasta que no termina de presentarse el candidato no figura en la lista ni se lo puede contratar.
- **N3 (hecha, 24/12):** el miembro de RRHH nace por el proveedor al crear la partida (puesto "Responsable de RRHH", sin nombre ni rasgos escritos: el mundo solo pide el alta con puesto, empresa y rubro); `partida.ts` ya no trae a Tomás ni a Lucía: la empresa empieza solo con RRHH y el resto se consigue contratando. La inducción pasa por él: se presenta con sus palabras (una llamada al despertador al crear la partida; sin texto fijo: si falla, la pantalla de inicio guía igual) y mientras no nace la pantalla de inicio muestra "Armando tu equipo" con un botón de reintento. Para pruebas y herramientas, `crearPartida` acepta `equipoInicial` (gente escrita a mano, `packages/motor/src/equipoDePrueba.ts`); los tests de `functions` y las pruebas de prompts usan una fachada del motor (`motorDePrueba.ts`, alias en `vitest*.config.ts`) que lo agrega por defecto. Las partidas existentes (de prueba) se borraron el 24/12 por pedido de Isidoro.
  - Queda cableado (a sacar en B, C y D): los botones de Equipo (publicar aviso, informe, contratar), el texto de la pantalla de inicio que guía a conseguir un piloto, el gancho de la primera sesión (un mensaje fijo del piloto al despegar) y las migraciones de mundos viejos, que conservan a quienes eran de esos mundos.
- **B (hecha, 24/12):** (1) el motor dice qué falta para cumplir un pedido como **recursos, no como puestos** ("una nave libre en la Tierra", "alguien libre que pueda pilotear una nave"): `queFaltaParaCumplir` en `pedidos.ts`. (2) Si un pedido venció sin cumplirse, el motor deja la salida `pedido-vencido` (informativa) con lo que faltaba en ese momento, o con "había con qué cumplirlo y nadie lo tomó". No la registra durante la primera sesión. (3) Cuando a un miembro lo despierta un pedido abierto que hoy no se puede cumplir, se le cuenta qué falta, el aceptar sale "no disponible" con ese motivo y se le ofrece la acción **`publicar-aviso`** (parámetro: el puesto, que elige él según lo que le falta a la empresa; el motor valida lo de siempre: puesto razonable, un aviso abierto por puesto, tope de avisos). Probado con Gemini real: RRHH, sin que nadie se lo dijera, publicó un aviso para Piloto. No hay regla de quién lo hace: se le ofrece a quien le llega la novedad y decide como persona (publica, consulta o no hace nada).
  - Queda a la vista: el motor todavía busca al que pilotea por el puesto "Piloto" (`queFaltaParaCumplir` y `conQueCumplirlo`); se saca cuando los puestos salgan de la plantilla del rubro. Y `publicar-aviso` solo se ofrece cuando llega un pedido sin cumplir; la oferta general (siempre disponible en la charla) es la etapa C.
- **C (hecha, 24/12):** cuando el dueño charla con un miembro (a solas o en el canal de la empresa), la charla le cuenta la **situación de la empresa** (`situacionDeLaEmpresa` en `charla.ts`: pedidos abiertos con lo que falta si no se pueden cumplir, candidatos esperando con lo que piden, naves esperando una decisión y avisos abiertos) y le ofrece **las mismas funciones que cuando algo le llega por su bandeja**: aceptar pedido, esperar carga, mandar de vuelta, contratar, descartar y publicar aviso. Es el mismo código que la bandeja (`accionesParaEntidades`): se deduce del estado del mundo, no hay tabla de quién hace qué. En la charla, publicar aviso se ofrece siempre (no hace falta un pedido trabado). Quien contesta decide como persona (actúa, pregunta o no hace nada); el motor valida y aplica dentro de la misma unidad de trabajo que el mensaje, y lo que hizo queda en el registro de eventos. Probado con Gemini real: el jefe le pidió a RRHH un piloto y publicó el aviso. Para que los criterios del dueño ("aceptá hasta 60.000") valgan también en la charla, `comando.ts` ahora le pasa `criteriosDe`.
  - Propuesta a confirmar: lo que hace un miembro en la charla se aplica al instante del mensaje, sin sumar la demora de señal si está lejos (igual que en la bandeja).
- **D (hecha, 24/12):** la pantalla del equipo queda solo para ver la lista y el legajo de cada persona (se sacó la sección "Contratar": publicar aviso, ver candidatos, pedir informe, contratar y descartar). Se sacaron del contrato y del servidor los comandos del dueño `publicarAviso`, `contratar` y `descartarCandidato` (y sus respuestas) y la lista fija de puestos contratables (`PUESTOS_CONTRATABLES`, en el modelo y en el motor). **Conseguir gente pasa solo por los miembros**: el dueño le habla a RRHH (a solas o en el canal), o a RRHH le llega la novedad por su bandeja, y decide como persona. El texto de primeros pasos de la pantalla de inicio ahora manda a hablar con RRHH.
  - Queda a la vista, sin tocar: (1) Las proyecciones de avisos y candidaturas siguen escribiéndose, pero la app ya no las lee. (2) (resuelto el 25/12/2026: ya no hay comandos del dueño sobre el mundo; ver aceptar pedido más abajo).
- **E (hecha, 25/12):** (1) El informe del candidato lo escribe un miembro por su cuenta: nueva función `informe-del-candidato` (`candidatoId`, `informe`), que se ofrece (en la bandeja y en la charla) mientras haya algún candidato sin informe. Se vio en el legajo qué notó en la entrevista (`entrevistasDe`: solo lo que se vio, nunca rasgos ni defectos) y qué decir lo decide quien lo escribe. El motor valida (miembro de la empresa, candidato existente, no pisa uno ya escrito, hasta 600 caracteres). Se sacó el comando del dueño `pedirInforme` y su respuesta, el texto de plantilla `informeBase` y el armado de hechos `hechosDelInforme`. (2) El mensaje del piloto al despegar en la primera sesión ya no es texto fijo: al aceptar el primer envío de la inducción el piloto escribe su propio aviso (`despegueDelPiloto`, mismo patrón que la bienvenida de RRHH). Si no hay proveedor, no hay cupo o falla, no hay mensaje y el envío sigue igual. Probado con Gemini real en ambos casos.
- **Tope de caja al contratar (hecho, 25/12; decidido por Isidoro):** el motor no deja contratar si la caja no cubre un mes de todos los gastos (sueldos y alquileres) con el nuevo sueldo incluido (`MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR`, en `topes.ts`). Quien intenta contratar recibe el motivo y decide como persona (descartar, esperar, consultar). **Es por ahora:** cuando exista el banco se levanta, y una empresa sin plata podrá pedir crédito o ir a hablar con alguien del banco.
  - Además, quien decide **ve los datos que necesita** (patrón decidido con Isidoro el 25/12: el motor da la información y los límites, la persona decide). Está estandarizado en `datosParaDecidir.ts`: una tabla tipada (`DATOS_QUE_NECESITA`) declara, por cada función del miembro, qué grupos de datos necesita (`finanzas`, `equipo`, `avisos`, `recursos`, `pedidos`); un solo armador los cuenta, cada grupo una vez y en el mismo orden, cuando la función se le ofrece (bandeja y charla, también `gastar`). Solo hechos del mundo, nunca rasgos ni defectos. Agregar una función sin declarar sus datos no compila, y un test revisa todas las constantes `FUNCION_*`. Reemplaza los textos sueltos de finanzas y de avisos. Probado con Gemini real: RRHH usó la caja y el gasto para decidir sobre una candidata con la caja corta (3 de 3). 
  - **Robustez del despertar (25/12):** (1) el proveedor reintenta una vez cuando el modelo no contesta JSON (antes solo reintentaba si el JSON no pasaba el esquema); si el reintento también falla, el error se propaga. (2) El error ahora cuenta qué vino y por qué cortó la IA. (3) La causa de la falla intermitente de la bienvenida: el despertar decía "mensaje del dueño" sin que hubiera ninguno, y el modelo inventaba uno y contestaba en prosa. La bienvenida de RRHH y el despegue del piloto ahora se despiertan con motivo `bandeja` (origen sistema: no hay mensaje del jefe) y las novedades lo dicen. Antes fallaba cerca de la mitad de las veces; después, 6 de 6 con Gemini real. También se corrigió el texto de la bienvenida, que todavía mandaba al jefe a publicar el aviso en la pantalla Equipo.
  - Despedir (decidido por Isidoro, 25/12/2026): pasó a ser función del miembro (`despedir`, `despedirDespierto` en el motor). Es una decisión crítica e irreversible: el miembro puede resolverla o consultársela al dueño con `preguntaAlDueno`, sin regla fija que lo obligue. El grupo de datos `indemnizaciones` le muestra cuánto cuesta cada baja. Se ofrece solo en la charla con el dueño. Se sacaron el comando del dueño y el botón de la pantalla Equipo. Probado con Gemini real.
  - Aceptar pedido (decidido por Isidoro, 25/12/2026): se sacó el comando `aceptarPedido` del dueño y el botón de la pantalla Panel; lo acepta un miembro con la función `aceptar-pedido`. El gancho de la inducción (el piloto avisa que despegó) ahora sale cuando un miembro acepta el pedido en la primera sesión, desde la charla. Con esto el dueño ya no actúa sobre el mundo con comandos: todo pasa por hablar con los miembros.
  - Primer miembro (decidido por Isidoro, 25/12/2026): la partida nueva ya no arranca con una persona de RRHH sino con una persona de apoyo (ayudante, asistente, secretario, secretaria, colaborador o colaboradora; el cargo se sortea). Es la puerta para empezar y puede ocuparse de cualquier ámbito; el dueño elige si arma una estructura o sigue con ella, y ella decide si pasa un tema a un especialista, lo hace o se lo consulta. El id interno sigue siendo `p-rrhh` (solo un identificador).
  - Compromisos (issue 177): cada miembro ve en sus datos para decidir lo que se anotó (las notas de sus despertadores a futuro) y, si alguno ya no se puede cumplir, avisarle a su jefe o jefa es cosa suya. El despertador propio ya no es solo del gerente de operaciones: el motor lo atiende para cualquier miembro de la empresa. Probado con Gemini real: ante un pedido vencido, el miembro avisó que ya no podía cumplir lo anotado.
