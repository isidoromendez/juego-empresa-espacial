# Backend: módulos y servicios

> **Estado: aprobado por Isidoro el 04/12/2026**, igual que [arquitectura.md](arquitectura.md), de la que este documento es el detalle del lado servidor. Las decisiones nuevas que suma están en la sección 16. Los diagramas C4 de contenedores, componentes y despliegue están en [c4.md](c4.md).

## 1. Resumen

- **Estilo:** núcleo funcional con una capa imperativa alrededor (*functional core, imperative shell*), organizado como hexagonal: el dominio no conoce Firebase ni Gemini; los conoce solo la capa de adaptadores.
- **CQRS liviano:** cada mundo tiene **un documento núcleo** (modelo de escritura, solo servidor, con todo lo oculto) y la PWA lee **proyecciones** (modelo de lectura) que el backend regenera en la misma transacción.
- **Cinco funciones** desplegables: una API de comandos, dos colas (motor e IA), un programador y un despachador de la bandeja de salida.
- **Consistencia:** cada comando es **una transacción** sobre el núcleo, con control optimista que ya trae Firestore. Nada externo (IA, push) ocurre dentro de la transacción: se anota en una **bandeja de salida** (*transactional outbox*) y se ejecuta después, con reintentos e idempotencia.
- **IA asíncrona y con caudal limitado:** los textos se generan en una cola de Cloud Tasks con límite de concurrencia (protege la cuota de Gemini) y reintentos. La demora de señal del juego tapa esa espera.
- **Determinismo:** el motor recibe el estado, el instante y un generador de azar con semilla guardada en el núcleo. Mismo estado y misma entrada dan el mismo resultado. Se puede reproducir cualquier bug.

```mermaid
flowchart TB
  subgraph Entrada["Adaptadores de entrada (functions/src/entrada)"]
    C["comando<br/>onCall"]
    PM["motorProgramado<br/>onSchedule 10 min"]
    QM["colaMotor<br/>onTaskDispatched"]
    QI["colaIA<br/>onTaskDispatched"]
    DS["despacharSalida<br/>onDocumentCreated"]
  end
  subgraph App["Aplicación (functions/src/juego/aplicacion)"]
    EC["ejecutarComando"]
    AM["avanzarMundo"]
    RD["redactar<br/>(responder, evento, parte, informe, resumen, memoria)"]
    DP["despachar<br/>(push, encolar IA)"]
    UOW["UnidadDeTrabajo<br/>transacción núcleo + proyecciones + anexos + salida"]
  end
  subgraph Motor["Dominio puro (packages/motor)"]
    direction LR
    ESP["espacio"] --- AG["agenda"] --- ECO["economia"] --- PER["personas"]
    RR["rrhh"] --- OP["operaciones"] --- CO["comms"] --- DE["decisiones"]
    ECS["ecosistema"] --- IN["induccion"] --- PR["proyecciones"]
  end
  subgraph Puertos["Puertos y adaptadores (functions/src/juego/adaptadores)"]
    REPO["RepositorioMundo<br/>Firestore"]
    MIA["ModeloIA<br/>Genkit + Gemini"]
    PUSH["Mensajeria<br/>FCM"]
    COLA["Colas<br/>Cloud Tasks"]
    CFG["Config"]
    REL["Reloj"]
  end
  C --> EC
  PM --> COLA
  QM --> AM
  QI --> RD
  DS --> DP
  EC --> UOW
  AM --> UOW
  RD --> UOW
  UOW --> Motor
  UOW --> REPO
  RD --> MIA
  DP --> PUSH
  DP --> COLA
  EC -.-> CFG
  EC -.-> REL
```

## 2. Unidades de despliegue

Un solo *codebase* de Cloud Functions (2.ª generación, Node 22, región según la decisión 3 de la arquitectura).

| Función | Disparador | Qué hace | Configuración inicial |
|---|---|---|---|
| `comando` | Llamable (`onCall`), App Check obligatorio | Recibe todos los comandos del jugador (un *command bus* tipado), avanza el mundo hasta ahora y aplica el comando | 512 MiB, 30 s, concurrencia 80, 0 instancias mínimas |
| `colaMotor` | Cola (`onTaskDispatched`) | Avanza **un** mundo. La usan el programador y los comandos que dejan trabajo pesado (ausencias largas) | 512 MiB, 120 s, 20 envíos concurrentes, 5 reintentos |
| `colaIA` | Cola (`onTaskDispatched`) | Ejecuta un trabajo de redacción con Gemini y aplica el resultado | 512 MiB, 60 s, concurrencia según la cuota de Gemini, 5 reintentos con espera creciente |
| `motorProgramado` | Programada (`onSchedule`, cada 10 min) | Busca mundos con eventos vencidos y encola un `colaMotor` por mundo; re-encola trabajos trabados | 256 MiB, 60 s |
| `despacharSalida` | Disparador de Firestore (`onDocumentCreated` en `salida`) | Procesa la cola de avisos del mundo: una notificación agrupada si corresponde, o espera (el barrido de `motorProgramado` la retoma) | 256 MiB, 30 s, reintentos activados |

**¿Por qué una sola función para todos los comandos?** Con Cloud Functions de 2.ª generación una instancia atiende muchas peticiones a la vez. Una función `comando` se mantiene caliente con poco tráfico; diez funciones, una por comando, tendrían diez arranques en frío. Autenticación, App Check, validación y cuota quedan en un solo lugar. Lo que tiene otro perfil de recursos y de fallas (la IA, el avance masivo) va en su propia cola.

## 3. Capas y paquetes

```
packages/
  modelo/            contratos compartidos: Comando, RespuestaComando, proyecciones, errores (zod)
  motor/             dominio puro, sin dependencias de Firebase
    nucleo/          tipo Nucleo, migraciones, azar con semilla, ids
    espacio/         reloj del juego, efemérides, ubicaciones, Δt, trayectorias, telemetría sintética
    agenda/          cola de eventos futuros y avanzar()
    economia/        libro de movimientos, caja, mercado, impuesto, rescate
    personas/        rasgos, relación, autoridad, decisión por defecto, hechos para la memoria
    rrhh/            avisos, candidaturas, contratar, despedir, sueldos
    operaciones/     trabajos, activos, asignación, viajes, mantenimiento, plantillas y módulos
    comms/           canales, mensajes, demora, borradores para redactar
    decisiones/      tarjetas, opciones, plazos, vencimientos
    ecosistema/      empresas simuladas, pedidos, regulador
    induccion/       guion de la primera sesión (máquina de estados)
    proyecciones/    núcleo → documentos de lectura
  contenido/         datos versionados: plantillas, catálogo, lugares, naves, números, textos

functions/src/
  entrada/           comando.ts, colaMotor.ts, colaIA.ts, programado.ts, despachador.ts
  aplicacion/        casos de uso: ejecutarComando, avanzarMundo, redactar/*, despachar, crearPartida
  puertos/           interfaces: RepositorioMundo, ModeloIA, Mensajeria, Colas, Config, Reloj, Telemetria
  adaptadores/       firestore/, genkit/, fcm/, tareas/, config/, reloj/
  ia/                prompts/*.prompt, esquemas de salida, armado de contexto, guardas
```

**Regla de dependencias:** `entrada → aplicacion → (motor, puertos)`; `adaptadores → puertos`. El motor no importa nada de `functions`. Un test de arquitectura (dependency-cruiser) rompe CI si alguien lo viola.

Cada módulo del motor expone lo mismo:

- `comandos`: manejadores de comandos del jugador.
- `reacciones`: manejadores de eventos (de la agenda o de otros módulos).
- `reglas`: cálculos puros (precios, tiempos, probabilidades).

Un despachador los registra en tablas. Los módulos se comunican con **eventos de dominio en memoria**: `NaveLlego` lo escuchan `operaciones` (entrega), `economia` (cobro), `personas` (cómo le fue al piloto) y `comms` (borrador del mensaje del piloto). El bucle procesa eventos hasta que no quedan, con un tope de profundidad contra ciclos.

## 4. El núcleo del mundo

### Qué es

Un documento por mundo, `mundos/{m}/nucleo/actual`, **solo servidor**. Tiene todo el estado que el motor necesita para decidir:

- reloj (`avanzadoHasta`), versión del esquema, estado del azar, contadores (matrículas);
- agenda (eventos futuros ordenados);
- empresas: caja, gastos fijos, metas, deudas, reputación;
- personas: rasgos, defectos ocultos, relación con cada empresa, ubicación, empleo, carga de trabajo;
- activos: estado, ubicación, parámetros de la trayectoria, mantenimiento, contrato;
- trabajos abiertos, decisiones abiertas, avisos y candidaturas vigentes;
- mercado (propelente, fletes, alquileres);
- huellas de las proyecciones (ver abajo).

Lo que crece sin límite **no** va en el núcleo: mensajes, bitácora, movimientos de caja, memoria de los agentes y el registro de comandos. Son **anexos**: colecciones de solo agregar.

### Por qué un documento

- **Una transacción, un documento:** sin bloqueos entre muchos documentos ni estados intermedios.
- **Barato:** avanzar un mundo es leer 1 documento, no 50.
- **Lo oculto no se filtra:** las reglas niegan todo acceso al núcleo; la PWA solo ve proyecciones.
- **Reproducible:** se guarda una foto diaria (`nucleo/{aaaa-mm-dd}`, 30 días) y el registro de comandos. Con la foto y los comandos se reproduce cualquier situación en un test.
- **Migrable:** el núcleo tiene `version`; al cargarlo pasa por `migrar()`, una cadena de funciones puras y testeadas.

**Tamaño:** un mundo del MVP (unas 10 empresas, 40 personas, pocas naves) entra holgado en decenas de KB; el límite de Firestore es 1 MiB por documento. Una prueba de carga en CI genera un mundo grande y falla si pasa de 300 KB.

**Límite conocido:** Firestore espera alrededor de una escritura sostenida por segundo en un mismo documento. Con un jugador por mundo sobra. Para el **multijugador** el núcleo se parte en `nucleo-mundo` (mercado, lugares, ecosistema) y un `nucleo-empresa` por jugador; lo que cruza empresas viaja como eventos con consistencia eventual. El código del motor ya trabaja por empresa para que ese corte sea mecánico.

### Proyecciones

`proyectar(nucleo)` es una función pura que devuelve los documentos de lectura (`empresas/{e}`, `activos`, `trabajos`, `decisiones`, `personas`, `legajos`, `canales`…). El núcleo guarda la huella (hash) de cada proyección escrita; la unidad de trabajo compara y **escribe solo las que cambiaron**, sin tener que leerlas.

### Telemetría sintética

La telemetría "en vivo" de una nave (combustible, temperaturas, posición) no se escribe segundo a segundo. Es una función determinística de la trayectoria, el tiempo, la semilla y los eventos (una avería cambia la curva). La calculan igual la PWA y el servidor. Costo de escritura: cero.

## 5. Contrato del motor

```ts
// packages/motor — firma pública (resumen)
export interface Ctx {
  ahora: Instante;          // hora real del servidor (ms)
  contenido: Contenido;     // plantillas, catálogo, números de la economía
  config: ConfigMotor;      // ajustes de balance
}

export interface Resultado {
  nucleo: Nucleo;           // estado nuevo (inmutable)
  anexos: Anexo[];          // mensajes, bitácora, movimientos, hechos de memoria
  salida: Salida[];         // trabajo externo: redactar, avisar
}

export function avanzar(n: Nucleo, ctx: Ctx): Resultado;
export function ejecutar(n: Nucleo, cmd: Comando, actor: Actor, ctx: Ctx): Resultado | ErrorDominio;
export function aplicarPropuestas(n: Nucleo, p: PropuestaIA, ctx: Ctx): Resultado;
export function avanzarResumido(n: Nucleo, ctx: Ctx): Resultado;   // ausencias largas
export function proyectar(n: Nucleo): Proyeccion[];
export function migrar(dato: unknown): Nucleo;
```

```ts
type Salida =
  | { tipo: 'redactar'; trabajo: TrabajoIA; cuando: 'ya' | 'al-leer' }
  | { tipo: 'avisar'; empresaId: Id; categoria: 'urgente' | 'novedad';
      plantilla: ClavePush; datos: Record<string, string>; canalId?: Id };
```

Los errores esperables (no alcanza la plata, la nave está en viaje) son valores (`ErrorDominio` con código), no excepciones. La capa de entrada los traduce a `HttpsError('failed-precondition', codigo)` y la PWA muestra el texto que corresponde a ese código.

### Módulos del dominio

| Módulo | Responsabilidad | Comandos | Eventos que emite |
|---|---|---|---|
| `espacio` | Fecha del juego, efemérides, ubicaciones, Δt, trayectorias TLI/LOI, telemetría | — | `NaveSalio`, `NaveLlego`, `TormentaSolar` |
| `agenda` | Cola de eventos futuros, `avanzar` por orden de vencimiento | — | (reenvía los eventos vencidos) |
| `economia` | Libro de movimientos, caja, sueldos, alquiler, cobros, impuesto, rescate | `contratarSeguro`, `pedirPrestamo` | `CajaEnRojo`, `RescateOfrecido`, `SueldoPagado` |
| `personas` | Rasgos, relación por empresa, autoridad, decisión por defecto, hechos para la memoria | — | `RelacionCambio`, `Renuncia` |
| `rrhh` | Avisos, candidaturas generadas por reglas, contratación, despido, aumentos | `publicarAviso`, `contratar`, `despedir`, `ajustarSueldo`, `pedirInforme`, `pedirCharla` | `CandidatoPostulado`, `Contratado` |
| `operaciones` | Trabajos, activos, asignación, viajes, mantenimiento, plantilla del rubro | `aceptarTrabajo`, `rechazarTrabajo`, `asignarTrabajo`, `programarMantenimiento` | `TrabajoAceptado`, `Averia`, `Entregado` |
| `comms` | Canales, mensajes con demora, respuesta prevista, borradores | `enviarMensaje`, `leerCanal`, `pedirResumen` | `MensajeRecibido` |
| `decisiones` | Tarjetas con opciones, costo, riesgo y plazo; vencimiento con la opción por defecto | `decidir` | `DecisionTomada`, `DecisionVencida` |
| `ecosistema` | Empresas simuladas, pedidos nuevos, precios, regulador | — | `PedidoNuevo`, `Inspeccion` |
| `induccion` | Guion de la primera sesión con tiempo comprimido | `avanzarInduccion` | `InduccionTerminada` |
| `proyecciones` | Núcleo → documentos de lectura | — | — |

## 6. Ciclo de un comando

```mermaid
sequenceDiagram
  participant P as PWA
  participant C as comando
  participant T as Transacción Firestore
  participant M as Motor
  participant S as despacharSalida

  P->>C: {mundoId, cmd, idempotencia, versionApi}
  C->>C: auth + App Check + zod + permisos + cuota de comandos
  C->>T: leer comandos/{idempotencia}
  alt ya procesado
    T-->>C: resultado anterior
  else nuevo
    C->>T: leer mundo + nucleo/actual
    C->>M: migrar → avanzar(ahora) → ejecutar(cmd)
    M-->>C: núcleo nuevo + anexos + salida
    C->>T: escribir núcleo, proyecciones cambiadas, anexos, salida, comandos/{idempotencia}
  end
  C-->>P: resultado (ids, estado)
  T-->>S: salida/{id} creado
  S->>S: push por FCM o encolar en colaIA
```

1. **Entrada:** la PWA manda el comando con una clave de idempotencia (ULID generado en el celular). Reintentar por mala señal no duplica nada.
2. **Validación:** usuario logueado, App Check válido, esquema zod, el usuario es dueño de la empresa en ese mundo, tope de comandos por minuto.
3. **Transacción:** lee mundo y núcleo, migra, avanza hasta ahora, ejecuta. Escribe todo junto. Si otro proceso tocó el núcleo, Firestore reintenta la transacción entera (el motor es puro, así que reintentar es seguro).
4. **Después del commit:** el disparador de `salida` hace lo externo. Si el push falla, se reintenta; si se duplica el disparo, el ítem ya está marcado como hecho.
5. **Respuesta:** el resultado del comando. La PWA no necesita esperar nada más: las proyecciones le llegan por los listeners de Firestore.

**Presupuesto de una transacción:** 2 lecturas + 4 a 10 escrituras. Las transacciones de Firestore duran como máximo 270 segundos, con un vencimiento por inactividad de 60; las nuestras duran milisegundos porque nunca esperan a la IA ni a la red.

## 7. Avance del mundo

- **Al abrir la app y en cada comando:** avance en línea, dentro de la misma transacción.
- **En segundo plano:** `motorProgramado` consulta `mundos` con `proximoEvento <= ahora` (índice) y encola una tarea `colaMotor` por mundo, con un id derivado de `mundoId + proximoEvento` para que Cloud Tasks no la duplique. Repartir por mundo aísla fallas y escala solo.
- **Ausencias largas:** si hay más de 7 días por procesar, se usa `avanzarResumido`: sueldos y alquileres por mes, envíos de rutina al rendimiento del "piloto automático", y un resumen para el parte. Determinístico y barato.
- **Hibernación:** un mundo sin abrir hace más de 3 días (parámetro de configuración `diasHibernacion`, no fijo en el código; se sube cuando haya más jugadores) deja de recibir ticks y push. Al volver, `abrirSesion` lo pone al día con `avanzarResumido`. Los mundos abandonados no cuestan nada.
- **Reloj para pruebas:** el puerto `Reloj` permite, solo en el emulador y en mundos marcados como de prueba, adelantar el tiempo. Así un preview prueba un viaje de 3 días en minutos.

## 8. Bandeja de salida

Cada ítem de `mundos/{m}/salida/{id}` tiene `tipo`, `estado` (`pendiente | hecho | fallido`), `intentos` y los datos. Se escribe en la misma transacción que lo originó (*transactional outbox*), así nunca queda un efecto perdido ni uno sin su causa.

- `despacharSalida` lo procesa y lo marca `hecho` con una transacción (idempotente ante disparos repetidos).
- `motorProgramado` re-encola los ítems `pendiente` con más de 15 minutos.
- Una política de TTL de Firestore borra los ítems hechos a los 7 días.

## 9. Servicio de IA

### Trabajos

| Tipo | Lo dispara | Cuándo | Modelo | Devuelve |
|---|---|---|---|---|
| `responder` | `enviarMensaje` | ya | Flash | texto, propuestas, recuerdos, ajuste de relación, decisión resuelta |
| `redactarEvento` | `leerCanal`; `abrirSesion` adelanta los 3 más urgentes (configurable) | al leer | Flash-Lite | texto del mensaje a partir del borrador |
| `parte` | `abrirSesion` con novedades | al leer | Flash-Lite | 3 o 4 líneas de la mano derecha |
| `informeRRHH` | `pedirInforme` | ya | Flash-Lite | informe del candidato; insinúa el defecto según la habilidad de RRHH |
| `charla` | `pedirCharla`, `pedirResumen` | ya | Flash-Lite | transcripción o resumen de una charla entre agentes |
| `memoria` | cada N mensajes leídos con una persona | baja prioridad | Flash-Lite | resumen de memoria actualizado |
| `plantilla` | `crearPartida` con rubro no hecho a mano | ya | Flash | plantilla validada contra el catálogo cerrado |
| `ecosistema` | `crearPartida` | ya | Flash | nombres, caras y descripciones; los números los pone el motor |

### Recorrido de un trabajo

```mermaid
sequenceDiagram
  participant Q as colaIA
  participant R as Firestore
  participant X as Armado de contexto
  participant G as Gemini (Genkit)
  participant M as Motor

  Q->>R: leer núcleo, memoria, últimos mensajes
  Q->>X: armarContexto(tipo, datos)
  X-->>Q: prompt con presupuesto de tokens
  Q->>G: generar con esquema de salida
  G-->>Q: JSON
  Q->>Q: validar esquema + guardas (1 reparación como máximo)
  Q->>R: transacción: leer núcleo actual
  Q->>M: aplicarPropuestas(núcleo, propuesta)
  M-->>Q: núcleo + anexos + salida
  Q->>R: escribir texto, núcleo, memoria, uso de IA
```

- **Fuera de la transacción:** la llamada a Gemini nunca ocurre con una transacción abierta. Primero se lee, se genera y se valida; después se abre una transacción corta que vuelve a leer el núcleo y aplica. Si el mundo cambió en el medio (por ejemplo, el jugador ya despidió al capitán), el motor descarta las propuestas que ya no valen.
- **Orden por canal:** los trabajos de un mismo canal se agrupan; uno redacta todos los pendientes en orden.
- **Idempotencia:** el id del trabajo es el del mensaje. Si el mensaje ya está redactado, el trabajo termina sin hacer nada.
- **Caudal:** la cola limita la concurrencia y los envíos por segundo a lo que permite la cuota de Gemini; Cloud Tasks reintenta con espera creciente.
- **Armado de contexto:** funciones puras por tipo de trabajo, con presupuesto de tokens y prioridades (personalidad y relación > hechos recientes > mensajes viejos). El prompt va de lo más estable a lo más variable (instrucciones, mundo, persona, conversación) para aprovechar el caché implícito de Gemini. Los prompts generados tienen tests de *snapshot*.
- **Relación en palabras:** el motor traduce los números a frases ("confía en vos; le dolió que no lo defendieras ante el cliente"). Los números nunca llegan al modelo ni a la PWA.
- **Guardas sobre la salida:** esquema zod, largo máximo, idioma, nada de cifras internas, acciones dentro de la lista permitida y parámetros dentro de la autoridad de esa persona, ajuste de relación acotado. Si falla: un reintento con el error como contexto y, si vuelve a fallar, texto de plantilla.
- **Cuota:** se **reserva** en la misma transacción que crea el trabajo (contador en `usuarios/{uid}/usoIA/{día}`) y se devuelve si el trabajo falla del todo. Sin cuota, el motor usa la plantilla en el acto y no encola nada.
- **Uso:** cada llamada registra modelo, tokens de entrada y salida, latencia y tipo de trabajo.
- **Decisiones en texto libre:** si el jugador contesta una decisión escribiendo en el canal, el trabajo `responder` recibe la decisión abierta y sus opciones en el contexto; la salida puede incluir `decisionResuelta`, que el motor valida como cualquier otra propuesta. Los botones de la tarjeta, en cambio, son el comando `decidir` y no usan IA.

### Puerto `ModeloIA`

```ts
export interface ModeloIA {
  generar<T>(pedido: {
    tarea: TipoTrabajoIA;          // define modelo, temperatura y prompt
    variables: Record<string, unknown>;
    esquema: ZodType<T>;
    limiteTokensSalida: number;
  }): Promise<{ salida: T; uso: UsoIA }>;
}
```

El adaptador real usa Genkit con el plugin de la API de Gemini; el modelo sale de `config/ia`. En tests y en CI se usa un adaptador falso que devuelve salidas fijas por tarea. Cambiar de proveedor (otro modelo de Google, OpenRouter) es escribir otro adaptador.

## 10. Avisos push

- El motor emite `avisar` con categoría y plantilla; nunca texto libre de la IA.
- La política vive en `functions/src/juego/aplicacion/avisos.ts` (`despacharCola`, `avisoDeLote`): cada ítem avisable de la bandeja de salida (`despachado: false`) espera en una **cola por mundo**; al entrar algo nuevo y en cada barrido de `motorProgramado` (cada 10 minutos, mundos con `avisosEnCola`) se toma todo lo pendiente y se manda **una sola notificación** ("3 novedades en tu empresa") si corresponde. Se descarta lo que la persona ya vio (abrió la app después) y lo que es solo historia. Un mensaje con demora de señal se avisa al llegar (`avisarDesdeMs`).
- Tope diario (5 para empezar; el primer diseño decía 4), intervalo mínimo de 15 minutos entre notificaciones y horario de silencio según la zona horaria del jugador. Lo que no sale por silencio, tope o intervalo **queda en la cola** y sale en la primera oportunidad. Lo urgente **no** rompe el silencio (ausencia sin castigo fuerte).
- El reclamo de los ítems es transaccional (`estado: 'reclamado'`): dos disparos a la vez no mandan el mismo aviso dos veces; un reclamo abandonado más de 5 minutos se reintenta.
- **(propuesta de diseño)** el motor evita que una decisión venza durante la noche del jugador: estira el plazo hasta la mañana.
- El adaptador de FCM manda a todos los dispositivos del usuario, con link directo al canal, y borra los tokens que FCM informa como inválidos.

## 11. Configuración

| Dónde | Qué | Quién la lee |
|---|---|---|
| `packages/contenido` | Plantillas, catálogo, lugares, naves, números base, textos | Motor (compilado) |
| `config/motor` (Firestore) | Ajustes de balance sin desplegar | Funciones, con caché de 60 s |
| `config/ia` (Firestore) | Modelo por tarea, cuotas por plan, política de prefetch | Funciones, con caché de 60 s |
| Secret Manager | `GEMINI_API_KEY` | Solo `colaIA` |

## 12. Contrato con la PWA

```ts
// packages/modelo — unión discriminada de comandos (extracto)
export const Comando = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('abrirSesion') }),
  z.object({ tipo: z.literal('enviarMensaje'), canalId: Id, texto: z.string().min(1).max(1000) }),
  z.object({ tipo: z.literal('decidir'), decisionId: Id, opcionId: Id }),
  z.object({ tipo: z.literal('publicarAviso'), puesto: Puesto, requisitos: z.string().max(500) }),
  z.object({ tipo: z.literal('contratar'), candidaturaId: Id, sueldo: Creditos }),
  // …
]);

export const PedidoComando = z.object({
  mundoId: Id, idempotencia: Ulid, versionApi: z.literal(1).or(z.literal(2)), cmd: Comando,
});
```

- La PWA usa un cliente tipado generado a partir de estos esquemas: `api.ejecutar({ tipo: 'decidir', … })`.
- **Versiones:** el servidor acepta la versión actual y la anterior. Así un preview con PWA nueva convive con funciones viejas y al revés.
- **Escrituras directas desde la PWA:** solo notas del legajo, tokens de push y preferencias, validadas por reglas.

## 13. Seguridad del lado servidor

- `enforceAppCheck` en `comando`; las colas solo aceptan llamadas de Cloud Tasks.
- Autorización en un solo lugar: `puedeActuar(uid, mundo, empresa)`.
- Tope de comandos por minuto por usuario (contador con ventana en `usuarios/{uid}`).
- Texto del jugador: máximo 1000 caracteres; va al modelo como dato, delimitado y nunca como instrucción.
- Rol de administrador por *custom claim* (`admin: true`, Isidoro): ver el núcleo de un mundo, reprocesar la salida, reiniciar un mundo. Nada de eso existe en la PWA de los jugadores.

## 14. Pruebas, observabilidad y empaquetado

### Pruebas

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Motor | Vitest + fast-check | Reglas y propiedades: la caja nunca es NaN, la agenda queda ordenada, mismo estado y comando dan el mismo resultado, las migraciones no pierden datos |
| Escenarios | Vitest | Fotos del núcleo + secuencia de comandos con resultado esperado ("la primera semana de un jugador") |
| Aplicación | Vitest con adaptadores en memoria | Casos de uso: idempotencia, cuota, propuestas inválidas descartadas |
| Integración | Emulator Suite (Firestore, Functions, colas, Auth) | Un comando real de punta a punta, la salida y la cola de IA con el modelo falso |
| Reglas | `@firebase/rules-unit-testing` | Que nadie lea el núcleo, la agenda, lo privado ni un mensaje antes de tiempo |
| Prompts | Snapshots + set de conversaciones de prueba | El prompt armado no cambia sin querer; con el modelo real, JSON válido y tono correcto (a mano o nocturno) |
| Arquitectura | dependency-cruiser | El motor no importa Firebase; las capas se respetan |

### Observabilidad

- Logs estructurados con `mundoId`, `comando`, `idempotencia`, duración, versión del núcleo y, en IA, modelo y tokens.
- Métricas basadas en logs en Cloud Monitoring: comandos por minuto, errores, latencia de IA, costo estimado de IA por día.
- Trazas de Genkit para ver cada llamada al modelo con su entrada y su salida.
- Alertas: tasa de errores, salida trabada, presupuesto.

### Empaquetado

Las funciones se **empaquetan con esbuild** en un solo archivo que incluye `motor`, `modelo` y `contenido`. Firebase sube la carpeta `functions` y la instala en la nube con npm, que no conoce los paquetes locales del monorepo; empaquetarlos evita ese problema y achica el arranque en frío. Genkit se carga solo en `colaIA`.

## 15. Costo por operación

| Operación | Lecturas | Escrituras | Otros |
|---|---|---|---|
| Comando típico | 2–3 | 4–10 | — |
| Avance programado de un mundo | 2 | 3–8 | 1 tarea de Cloud Tasks |
| Respuesta con IA | ~25 (núcleo, persona, memoria, 20 mensajes) | 3–5 | 1 llamada a Gemini |
| Push | 1–2 | 1 | 1 envío de FCM (sin costo) |

Con la cuota gratuita de Firestore (50.000 lecturas y 20.000 escrituras por día) entran unos 55 jugadores activos por día, contando también las lecturas de los listeners de la PWA. El detalle por cantidad de jugadores está en la sección 11 de [arquitectura.md](arquitectura.md); el costo que importa es el de la IA.

## 16. Decisiones nuevas (aprobadas el 04/12/2026)

1. **Núcleo del mundo en un documento** solo servidor + proyecciones de lectura (CQRS liviano). Se parte por empresa al llegar el multijugador.
2. **Una función `comando`** para todos los comandos, más colas separadas para el motor y la IA.
3. **Bandeja de salida transaccional** para push y trabajos de IA.
4. **IA asíncrona por Cloud Tasks**, con caudal limitado y sin transacciones abiertas durante la llamada.
5. **Hibernación** de mundos sin abrir por 3 días (configurable) y avance resumido al volver.
6. **Telemetría sintética** determinística, sin escrituras por segundo.
7. **Funciones empaquetadas con esbuild.**
