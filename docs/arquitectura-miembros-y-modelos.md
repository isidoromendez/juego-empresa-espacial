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

## 15. Orden posible para construirlo

> **Decidido por Isidoro (19/12/2026):** el camino es **dos módulos separados en el mismo repo**, con el contrato como única frontera, y no dos servicios desplegados por separado desde el principio. El **orden de las etapas** que sigue sigue siendo **(propuesta)** y **sin implementar**: Isidoro pidió no implementar nada en esta etapa.

La arquitectura actual ya tiene capas con `dependency-cruiser`, que es lo que permite que un módulo no importe al otro. Eso deja **partir primero por módulos, no por servicios**, y desplegar por separado recién al final, solo si hace falta.

```mermaid
flowchart LR
  classDef etapa fill:#eeeeee,stroke:#888888,color:#222222
  e0["<b>0. Cerrar el diseño</b><br/>este documento<br/>y pasar a decisiones.md"]:::etapa
  e1["<b>1. Contrato y catálogo</b><br/>como tipos en packages/modelo<br/>sin mover código"]:::etapa
  e2["<b>2. Calendario único</b><br/>dueño por evento, despertadores<br/>hábito de respuesta"]:::etapa
  e3["<b>3. Separar los miembros</b><br/>paquete propio que solo<br/>conoce el contrato"]:::etapa
  e4["<b>4. Primera función</b><br/>aceptar un pedido pasa a ser<br/>función de la Empresa"]:::etapa
  e5["<b>5. Canal de la empresa</b><br/>con las reglas de aviso"]:::etapa
  e6["<b>6. Más adelante<br/>decidir si se despliega<br/>como servicio aparte</b>"]:::etapa
  e0 --> e1 --> e2 --> e3 --> e4 --> e5 --> e6
```

La idea 14 ya proponía empezar migrando "aceptar un pedido" y después los avisos urgentes. Con este orden, esa migración llega recién cuando el contrato existe.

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
- **Los topes duros de seguridad se quedan hardcodeados,** todos juntos en un solo lugar fácil de encontrar (propuesta del lugar: `packages/modelo`, archivo `topes.ts`). Ahí van, por ejemplo, el tope de gasto, el máximo de un pago fijable y los límites de tamaño de la memoria y el historial.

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

  K["<b>Contrato</b><br/>packages/modelo<br/>única frontera entre los dos módulos<br/>y topes de seguridad"]:::contrato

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
- **Los dos módulos solo comparten el contrato** (`packages/modelo`) y los topes de seguridad. Ninguno importa código del otro.
- **Hacia el proveedor, el juego tiene un puerto** ("proveedor de personas"). Hoy su adaptador llama al módulo dentro del mismo proceso; si se separan, el adaptador pasa a ser HTTP y nada más cambia.
- **El proveedor tiene sus propios puertos de salida:** el modelo de IA, su repositorio de personas y, si hace falta, un notificador. Su almacenamiento es propio, separado del documento del mundo. Eso por sí solo **no** resuelve el límite de 1 MiB de Firestore, que es por documento: lo resuelve cómo se guarda. Propuesta: **un documento por persona**, con lo que crece sin techo (historial, recuerdos) en subcolecciones o con poda, de modo que ningún documento se acerque al límite (riesgo 5 de la sección 14).
- **Cómo se hace cumplir:** `dependency-cruiser` suma reglas por módulo: el dominio no importa adaptadores ni Firebase, y un módulo no importa al otro, solo al contrato. Hoy el test de arquitectura ya cubre las capas de `functions`; se extiende a las dos partes.
