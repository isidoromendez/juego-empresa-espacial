# Ideas para próximas versiones

Lista viva. Isidoro tira las ideas de a una y Claude las organiza acá, para decidir en cada versión cuáles se implementan. **Todo lo de este documento es idea o propuesta: nada está decidido** hasta que Isidoro lo confirme (las decisiones van en [decisiones.md](decisiones.md)).

Cómo se anota cada idea: **Qué es**, **Por qué**, **Cómo encaja** (con la arquitectura aprobada), **Costo o riesgo** y **Estado** (`idea`, `evaluada`, `elegida para vX`, `descartada`).

## Índice

| # | Idea | Fecha | Estado |
|---|---|---|---|
| 1 | [Versión para la tele (Android TV)](#1-versión-para-la-tele-android-tv) | 13/12/2026 | idea |
| 2 | [Onboarding guiado por un miembro del equipo](#2-onboarding-guiado-por-un-miembro-del-equipo) | 13/12/2026 | idea |
| 3 | [Traer tu propia clave de IA (proveedor y modelo a elección)](#3-traer-tu-propia-clave-de-ia-proveedor-y-modelo-a-elección) | 13/12/2026 | idea |
| 4 | [Varias empresas por cuenta (grupo de empresas)](#4-varias-empresas-por-cuenta-grupo-de-empresas) | 13/12/2026 | idea |
| 5 | [Página web del juego](#5-página-web-del-juego) | 13/12/2026 | idea |
| 6 | [Wiki del juego (física real)](#6-wiki-del-juego-física-real) | 13/12/2026 | idea |
| 7 | [Lineamientos del dueño para la empresa](#7-lineamientos-del-dueño-para-la-empresa) | 13/12/2026 | idea |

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

## 3. Traer tu propia clave de IA (proveedor y modelo a elección)

- **Qué es:** que el jugador pueda elegir su proveedor de modelos, cargar su propia API key y elegir el modelo que quiere usar. Así los textos de su empresa no consumen tokens del juego. Isidoro lo planteó también como camino para "abrir" el juego (a definir qué significa abrirlo: ¿a más jugadores sin pagar el costo de IA? ¿código abierto?).
- **Por qué:** el costo de IA es el principal costo variable del juego (estimado en USD 0,35–1,40 por jugador activo al mes, [arquitectura-backend.md](arquitectura-backend.md)). Si lo pone quien juega, el juego puede crecer sin que cada jugador nuevo le cueste a Isidoro, y quien quiere un modelo mejor o más barato lo elige.
- **Cómo encaja:** el dominio no conoce Gemini: la IA entra por el puerto `ModeloIA` y el adaptador usa Genkit, que soporta varios proveedores; el modelo ya sale de `config/ia`. Haría falta un adaptador que resuelva proveedor, modelo y clave **por jugador** en vez de la clave única (`GEMINI_API_KEY` en Secret Manager, que solo ve `colaIA`). La regla "la IA propone, el motor dispone" ayuda: el motor valida y re-valida lo que devuelve cualquier modelo, y el juego funciona con plantillas si la IA falla o no hay saldo.
- **A resolver:** (1) Dónde se guarda la clave de cada jugador: nunca en el cliente ni en Firestore en claro; cifrada (por ejemplo con Cloud KMS) y legible solo por `colaIA`. Una clave por jugador en Secret Manager puede salir caro o chocar con límites. (2) Calidad desigual entre modelos: definir una lista de modelos probados y un mínimo (salida estructurada, castellano rioplatense), y un chequeo al cargar la clave. (3) Qué pasa si la clave falla o se queda sin saldo: degradar a plantillas, avisar sin castigar. (4) Caudal: la cola limita por la cuota de Gemini; con varios proveedores habría que limitar por jugador. (5) Cómo convive con la monetización decidida (gratis con límite + suscripción): ¿la clave propia es una alternativa a la suscripción o va aparte? (6) Riesgo para el jugador: una clave filtrada o mal configurada puede costarle plata; advertir y sugerir claves con tope de gasto.
- **Costo o riesgo:** medio a alto por la custodia de claves de terceros (seguridad y soporte), aunque el cambio de proveedor ya está previsto en la arquitectura.
- **Estado:** idea.

## 4. Varias empresas por cuenta (grupo de empresas)

- **Qué es:** que una cuenta pueda crear más de una empresa y cambiar de una a otra, como un grupo de empresas del mismo dueño.
- **Por qué:** más juego por jugador (distintos rubros, probar otra estrategia sin perder la primera) y más profundidad: el dueño de un grupo.
- **Cómo encaja:** todo cuelga de `mundos/{mundoId}` y hoy hay un mundo por persona (id `m-{uid}`, [decisiones.md](decisiones.md)). El cambio ya se anticipó como de esfuerzo moderado: el id pasaría a ser un registro de miembros, no derivado del uid. La pantalla necesita un selector de empresa; los canales, avisos y el estado siguen siendo por empresa.
- **A resolver:** (1) ¿Cada empresa vive en su propio mundo, con su reloj, o varias empresas del mismo dueño comparten un mundo (y pueden hacer negocios entre sí)? Es la misma pregunta de fondo que el multijugador y la hibernación ([preguntas-abiertas.md](preguntas-abiertas.md)). (2) Costo: cada empresa activa suma IA, lecturas y eventos programados, y la hibernación (3 días hoy) ayuda solo con las que se dejan de usar. Hay que decidir qué cuenta contra el límite del plan gratis y cuántas empresas permite cada plan. (3) Avisos push: tope diario y agrupación por cuenta, con indicación de qué empresa avisa. (4) ¿Se ven datos agregados del grupo (caja total, alertas de todas) o solo una empresa a la vez? (5) Conexión con la idea 3: una clave propia de IA sirve para todas las empresas de la cuenta.
- **Costo o riesgo:** medio; toca el modelo de datos y el costo por jugador, pero no el motor.
- **Estado:** idea.

## 5. Página web del juego

- **Qué es:** una buena página del juego que motive y explique: cómo funciona, por qué está bueno, cómo se instala y se usa, casos de uso, animaciones y otros detalles de diseño (el diseño se encara después). Más adelante, secciones en tiempo real pensadas para cuando llegue el multijugador.
- **Por qué:** hoy el juego solo se encuentra con el link; una página sirve para explicar la idea (la demora de señal, la empresa en el espacio) a quien no la conoce y para convertir visitas en jugadores.
- **Cómo encaja:** la PWA ya se publica en Firebase Hosting (`light-delay.web.app`). Hosting permite varios sitios en el mismo proyecto, así que la página podría vivir aparte de la app (por ejemplo la portada en un sitio y el juego en otro) sin tocar el backend. "Descargar" en la práctica es instalar la PWA desde el navegador (sin tienda), así que la página tendría que explicar ese paso en iPhone y en Android. Las animaciones pueden mostrar la mecánica central: mensajes que llegan con la demora de la luz y cuentas regresivas con Δt, con la estética de la consola de misión ([ui.md](ui.md)).
- **A resolver:** (1) Si la página es un sitio aparte o una ruta de la misma PWA (afecta el peso de la app y el SEO). (2) Qué se promete: nada del multijugador ni de la suscripción hasta que estén decididos; el límite del plan gratis tampoco está definido. (3) Chequeo formal del nombre (marcas, dominios, tiendas) antes de publicar ([preguntas-abiertas.md](preguntas-abiertas.md)), y dominio propio. (4) Qué sería "tiempo real" en la página sin multijugador (por ejemplo la posición real de los planetas de hoy, que ya calcula el motor con efemérides); con multijugador, datos vivos del mundo compartido, cuidando privacidad y costo de lecturas. (5) Idioma: castellano primero, como el juego. (6) Cómo se mide si funciona (visitas que instalan), sin sumar Analytics si no se decide.
- **Costo o riesgo:** bajo en infraestructura (Hosting estático); el trabajo está en el diseño, el texto y las animaciones. Riesgo de prometer de más antes de que el juego lo cumpla.
- **Estado:** idea.

## 6. Wiki del juego (física real)

- **Qué es:** una wiki dentro de la web del juego con información común del espacio y del mundo del juego. Ejemplo: si tengo una nave en mi empresa, busco ahí sus características: de qué se trata, qué tripulación lleva, qué capacidad de carga tiene, dónde se fabrica, cuánto cuesta y qué energía o propulsión usa. Se arma por partes; un primer tema posible son los tipos de naves disponibles.
- **Por qué:** sostiene la regla de la **ciencia dura**: la física real es la máxima del juego. Se admiten licencias para simplificar lo que lo haría sumamente complejo, pero todo parte de física real. Una wiki hace visible esa seriedad, ayuda a decidir (qué nave conviene para cada trabajo) y le da profundidad a quien quiere aprender.
- **Cómo encaja:** hay un paquete previsto para los datos hechos a mano y versionados (`packages/contenido`: lugares, modelos de naves, números de la economía; [arquitectura.md](arquitectura.md)). La propuesta es que **la wiki se genere desde esos mismos datos** que usa el motor, para que lo que dice la wiki y lo que pasa en el juego no se contradigan. Cada entrada podría enlazar desde el juego (la ficha de una nave en Operaciones lleva a su página de la wiki) y vivir en la web de la idea 5 o dentro de la PWA.
- **Contenido posible, por partes:** tipos de naves; dónde se fabrican (astilleros, [rubros.md](rubros.md)); costos; propulsión y energía; tripulación y carga; lugares del sistema solar ([mundo.md](mundo.md)); cómo funciona la demora de señal.
- **A resolver:** (1) Qué se simplifica en cada tema y cómo se dice: cada página debería tener una sección "Simplificaciones" que indique en qué se aparta de la física real y por qué, para no mezclar lo real con lo de juego. (2) Fuente de los datos reales (hoy no hay números de naves fijados; los modelos son propuesta y lo que se escriba tiene que ser coherente con la economía del 03/12). (3) Si la wiki se escribe a mano, con ayuda de la IA o desde los datos (y cómo se revisa que la física sea correcta). (4) Qué se muestra a quien no es jugador: la wiki abierta podría atraer gente a la página (idea 5). (5) Qué no debe revelar: lo oculto del motor (personalidad y defectos de las personas, estado interno de la economía) no va a la wiki. (6) Idioma: castellano primero.
- **Costo o riesgo:** bajo en infraestructura (contenido estático generado en el build); el trabajo grande es el contenido y la revisión de la física. Riesgo de inconsistencia si los datos viven en dos lugares.
- **Estado:** idea. Primer tema sugerido si se elige: tipos de naves.

## 7. Lineamientos del dueño para la empresa

- **Qué es:** que el dueño pueda cargar en algún lugar bajadas de línea para la empresa y su gente. Ejemplo dado por Isidoro: "los empleados tienen que andar de corbata roja". Puede ser algo trivial, de estilo o de cultura, o algo que cambia cómo se trabaja ("no se vuela de noche", "siempre dos revisiones antes de despegar").
- **Por qué:** es lo que hace que la empresa sea de uno y no una genérica: el dueño le pone su sello. Va con la regla de que los agentes tienen personalidad y recuerdan cómo los trataste: cada uno reacciona distinto (el que cumple sin chistar, el que protesta, el que lo cumple a medias).
- **Cómo encaja:** los lineamientos serían datos de la empresa que el motor guarda (alta, cambio y baja por comando, como el resto de las acciones del dueño) y que el armado de contexto de la IA suma al de cada agente ([arquitectura-backend.md](arquitectura-backend.md)), para que lo digan, lo cumplan o lo discutan según su personalidad. Un lugar natural para cargarlos es la pestaña Equipo ([ui.md](ui.md)), por ejemplo una sección "Lineamientos" o "Cultura de la empresa".
- **Dos clases posibles (a decidir):** (a) *de ambientación*, texto libre sin efecto en las reglas, que solo cambia cómo se escribe y se actúa (la corbata roja); (b) *con efecto en el juego*, elegidos de un catálogo cerrado con consecuencias que calcula el motor (por ejemplo una política de seguridad que baja el riesgo de averías pero demora los despachos). Respeta "la IA propone, el motor dispone": el texto libre nunca cambia números por sí solo.
- **A resolver:** (1) Demora de señal: un lineamiento llega a cada persona según su distancia; a un capitán en Marte le llega minutos después, y puede haber un período de transición. (2) Costo de IA: cada lineamiento suma tokens al contexto de cada agente; hace falta un tope de cantidad y largo, y prioridad frente a lo demás del contexto. (3) Seguridad: el texto libre del jugador entra a los prompts, así que hay que tratarlo como entrada no confiable (límites, filtrado) y que no pueda pisar las reglas del juego ni la ciencia dura. (4) Si se puede ordenar algo imposible o absurdo (¿qué pasa?, ¿el agente lo discute?). (5) Efecto en la relación: dar órdenes que molestan debería pesar en cómo te ven (se enlaza con la memoria de cómo los trataste). (6) Historial: poder ver y deshacer lineamientos, con fecha. (7) Si algunos aplican a todos o solo a un puesto, una nave o un rubro.
- **Costo o riesgo:** bajo a medio; lo de ambientación es casi gratis (texto que entra al contexto), lo de efectos reales necesita diseño del motor y de la economía.
- **Estado:** idea.
