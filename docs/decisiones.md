# Decisiones

Registro de lo que **decidió Isidoro**, por fecha. Lo que no figura acá y está marcado "(propuesta)" en otros documentos sigue abierto.

## 28/11/2026 — primera charla

Ideas centrales: dueño de una empresa espacial, agentes de IA con memoria que se entrevistan, RRHH que contrata por vos, rubro libre, mundo espacial creíble (ciencia dura), sandbox sin final, tiempo real, agentes que toman la iniciativa, demora de señal según la posición, PWA.

## 29/11/2026

- El juego tiene que ser atractivo y, si se puede, rentable (al menos cubrir los costos de IA).
- **Ritmo:** pocos mensajes por día, pero que importen.
- **Ausencia:** si el jugador no entra, la empresa sigue sola pero peor; sin castigo fuerte.
- **Plata** del juego ficticia; **sin quiebra total** (las crisis se resuelven con préstamo o inversor).
- **Monetización:** gratis con límite + suscripción. No se venden ventajas sueltas.

## 30/11/2026

- **Nombre: Light Delay.** En inglés. Búsqueda rápida: no apareció otro juego o app con ese nombre (se descartó "Orbital Inc." porque "Orbital" ya está muy usado en tiendas).
- **Fecha del mundo:** arranca en **2070** y corre en tiempo real: **fecha del juego = fecha real + 44 años** (el 30/11/2026 real es el 30/11/2070 del juego).
- **Posiciones planetarias reales** (efemérides de 2070 en adelante) para calcular ventanas de lanzamiento y demora de señal.
- **Plata inicial:** capital semilla que alcanza para contratar **2 o 3 personas** y sostener la operación **~3 meses** de tiempo real sin facturar.
- **Sin plata:** aparece un **inversor o banco** que presta con condiciones (se queda con una parte de la empresa o pone metas).
- **Moneda:** **créditos**, moneda genérica del sistema solar.
- **Motor vs. IA** (punto de partida):
  - El **motor, con reglas**, maneja viajes, tiempos, demora de señal, precios, plata, pedidos de rutina, eventos (averías, tormentas, pedidos nuevos) y los perfiles base de los candidatos (puesto, habilidades, defectos ocultos).
  - La **IA** se usa solo para lo que el jugador va a leer: sus conversaciones, los mensajes que le mandan los agentes cuando pasa algo y las entrevistas de RRHH (resumidas en un informe, salvo que pida la charla completa).
  - Regla de oro: **si el jugador no lo va a leer, no se gasta IA.**
- **Multijugador:** segunda etapa. Por ahora un jugador por mundo, pero los datos se diseñan desde el principio con un "mundo" compartido. A futuro, las empresas de distintos jugadores pueden ser clientes, proveedores o competencia, negociando a través de sus agentes (no chat directo entre jugadores).
- **Plantillas de rubro:** tres hechas a mano (**logística**, **taller de reparación de naves** — desde el 03/12, **astillero y taller** —, **minería lunar**); cualquier otro rubro lo arma la IA y se lo muestra al jugador para que lo confirme o ajuste.
- **Ecosistema de empresas simuladas:** la IA genera al crear el mundo, una sola vez, empresas no jugadoras de varios rubros para que el sistema funcione (clientes, proveedores, competencia). Después el motor las mueve con reglas.
  - **Livianas** (la mayoría): solo datos y reglas (qué compran, qué venden, cuánto pagan, qué tan confiables son). No gastan IA.
  - **Con cara:** cuando una te contacta, aparece un agente con nombre, personalidad y memoria que habla por ella.
- **Primer corte del MVP:** ver [mvp-y-tecnica.md](mvp-y-tecnica.md).

## 03/12/2026

- **Números de la economía** (punto de partida; se ajustan con un estudio y con playtests):
  - Escala: **1 crédito ≈ 1 dólar**.
  - Sueldos: empleado común **~6.000 créditos/mes**; senior (capitán, jefe) **~10.000**.
  - No arrancás con nave propia: **alquilás una chica** para Tierra–Luna, **~20.000/mes**.
  - **Capital semilla: 150.000 créditos** (2 o 3 empleados + nave alquilada ≈ 45.000/mes → ~3 meses).
  - Envío Tierra–Luna: paga **15.000 a 40.000** según carga y urgencia.
  - Rescate: el banco o inversor pone **100.000** a cambio de un **20 %** de la empresa o una meta de facturación.
- **Sesión típica** (3 a 10 minutos):
  1. **Parte de lo que pasó** mientras no estabas (3 o 4 líneas de tu mano derecha).
  2. **Entre 1 y 3 decisiones que importen**, con costo y riesgo, sin respuesta obvia: gente, negocio, crisis o vínculos.
  3. **Algo que queda pendiente** que da ganas de volver.
  - Si no decidís, tu gente decide por vos según su personalidad.
- **Primera sesión** (15 a 20 minutos, con el tiempo comprimido solo esta vez): describís la empresa y la IA arma la plantilla → se presenta tu jefa de RRHH → elegís piloto entre 3 candidatos → aceptás un primer envío fácil a la Luna → la nave sale → el piloto te escribe y queda el gancho ("llega en 3 días").
- **En qué se gasta la plata** (para que siga importando):
  - Gastos que crecen: sueldos que suben con la experiencia (si no, se van a la competencia), mantenimiento que crece con el uso (si lo salteás, más averías), seguros opcionales.
  - Metas grandes: **nave propia (~400.000)**, oficina o depósito en la Luna, y a largo plazo **llegar a Marte**.
  - Curva: primeros meses ajustados → juntar para la nave propia → siempre aparece una meta nueva.
- **Próximo tema:** interfaz gráfica.
- **El estado de la gente no se muestra con números** (decidido): nada de barras de humor, lealtad o relación en la interfaz. El motor lleva esos valores por dentro, pero se perciben de forma humana:
  - cómo escribe (más seco, más corto, sin la broma de siempre);
  - cuándo contesta (tarda más de lo que explica la demora de señal, o no contesta);
  - qué hace (llega tarde, comete errores, pide una reunión);
  - lo que dicen otros (el parte de tu mano derecha, un compañero; pueden equivocarse);
  - preguntar (RRHH te da su opinión, no un dato).
  - Las señales son varias y redundantes, para que el jugador atento las vea venir y nada parezca injusto.
  - La **ficha del equipo** tiene solo hechos (puesto, antigüedad, sueldo, ubicación, último contacto) y un campo de **notas del dueño**.
- **Rubros mínimos del ecosistema:** 6 rubros (logística, minería lunar, estación orbital, astillero y taller, lanzador terrestre, banco). Solo logística es jugable en el MVP; el resto, simulado. **Taller y astillero se unen en un solo rubro.** Ver [rubros.md](rubros.md).
- **Una sola app para todos los rubros:** estructura común + módulos por rubro elegidos de un catálogo cerrado por la IA al crear la plantilla. Ver [modulos.md](modulos.md) (el catálogo concreto es propuesta).
- **Estado liviano** (decidido, con condición: solo si suma interés y ayuda a controlar la economía):
  - **MVP:** un **impuesto automático** (porcentaje de la facturación, lo cobra el motor sin decisiones) que funciona como sumidero de plata contra la inflación; y un **regulador como agente** que aparece de vez en cuando (inspecciones, alertas; ej. el control de tráfico orbital que avisa la tormenta solar). Actor neutral, ni villano ni ideológico; nada de trámites ni formularios.
  - **Después (no ahora):** permisos de ruta, normativas que cambian, regímenes distintos por administración (Tierra, Luna, Marte) y elegir dónde registrar las naves según impuestos (como las banderas de conveniencia).
  - **Idea a futuro:** jugadores que no sean empresas, sino **políticos** (ver [preguntas-abiertas.md](preguntas-abiertas.md)).

## Decisiones del 04/12/2026 (arquitectura)

Isidoro aprobó la arquitectura técnica. Detalle en [arquitectura.md](arquitectura.md) (sección 13) y [arquitectura-backend.md](arquitectura-backend.md) (sección 16).

- **Plataforma:** motor e IA en Cloud Functions (Genkit + Gemini); región `us-central1` para Firestore y funciones; PWA en React + Vite + TypeScript, sin Expo; login con Google; un solo proyecto Firebase (`light-delay`) hasta tener jugadores reales; Flash-Lite para textos cortos y Flash para conversaciones; castellano primero.
- **Plan Blaze:** activado el 04/12/2026, con alerta de presupuesto de USD 20 al mes (avisos a 10, 18 y 20; no es un tope).
- **Backend:** núcleo del mundo en un documento solo servidor con proyecciones de lectura; una función `comando` más colas para motor e IA; bandeja de salida transaccional; IA asíncrona por Cloud Tasks; telemetría sintética; funciones empaquetadas con esbuild.
- **Hibernación a los 3 días** (en lugar de los 14 propuestos), como parámetro de configuración, porque por ahora juegan Isidoro y dos o tres personas más. Se sube cuando haya más jugadores.

## Decisiones del 12/12/2026 (hosting y login)

- **Hosting publicado:** la PWA vacía está en `light-delay.web.app`; cada PR comenta su preview y cada merge a `main` publica. La cuenta de servicio `github-deploy` (secreto `FIREBASE_SERVICE_ACCOUNT_LIGHT_DELAY`) hoy solo puede desplegar Hosting.
- **Puente temporal para `usuarios/{uid}`:** hasta que exista la función `comando` (PR 0.5), la PWA crea su propio documento de usuario la primera vez que alguien entra, con solo `nombre`, `zonaHoraria` y `creadoEn`. Las reglas no dejan actualizarlo ni borrarlo ni escribir `plan` o `mundos`. Cuando llegue `comando`, la creación pasa al servidor y se cierra esa regla.
- **Nombre en la interfaz:** por ahora no se muestra; se retoma más adelante.

## Decisiones del 12/12/2026 (mundo del MVP)

- **Un mundo por persona para el MVP** (id `m-{uid}`). Primero se prueba cómo se siente el juego y recién después se va al multijugador. Cambiarlo después es de esfuerzo moderado (el id pasaría a un registro de membresías y habría que ajustar las reglas); migrar mundos existentes cuesta más con cada partida real, y hoy no hay ninguna. Queda como deuda conocida.
- **Versiones y vuelta atrás (`releases.md`) después del MVP:** primero se llega a la primera versión del MVP y recién entonces se define cómo se publican versiones y cómo se vuelve atrás. Mientras no haya jugadores reales ni problemas de compatibilidad hacia atrás, no hay apuro.

## Propuestas del 13/12/2026 (pantalla de empresa nueva)

- **(propuesta)** Al crear la empresa se elige el rubro entre las tres plantillas hechas a mano (logística, taller y astillero, minería lunar) o "Otro rubro", que se escribe libre. Así se respeta "rubro libre" y no hay que tipear lo que ya existe. Cuando haya plantillas por rubro en el motor, la lista sale de ahí.

## Propuestas del 13/12/2026 (contratación, PR 5.1)

- **(propuesta)** Puestos publicables: Piloto, Mecánico y Gerente de operaciones. Un solo aviso abierto por puesto.
- **(propuesta)** Cada aviso trae 3 candidatos: el primero entre 30 y 90 minutos después de publicarlo y cada uno de los otros entre 2 y 10 horas después del anterior (tiempo real).
- **(propuesta)** Cada candidato sale del azar del motor (nombre, lugar, rasgos y defectos ocultos) y pide entre el 90 % y el 130 % del sueldo común. Rasgos y defectos nunca salen del servidor.
- **(propuesta)** Hasta el 5.2 el aviso lo publica el dueño; después, la jefa de RRHH.

## Propuestas del 13/12/2026 (informe de RRHH, PR 5.2)

- **(propuesta)** La empresa del jugador arranca con una jefa de RRHH, Marina Soler (sueldo común, rasgos fijos). Los mundos que ya existen la reciben por migración.
- **(propuesta)** RRHH capta el defecto oculto de un candidato si el promedio de su empatía y su disciplina es 0,55 o más; si no, no nota nada. Lo dice como una impresión, nunca nombra el defecto.
- **(propuesta)** El informe sale al pedirlo y queda guardado: pedirlo otra vez no gasta IA ni lo cambia. La IA solo redacta lo que el motor le pasa; nunca ve rasgos ni defectos.

## Propuestas del 13/12/2026 (contratar y despedir, PR 5.3)

- **(propuesta)** Contratar es por el sueldo que pide el candidato, sin negociar. Al contratar, los otros candidatos del mismo aviso se descartan y el aviso se cierra.
- **(propuesta)** Despedir paga un mes de sueldo de indemnización en el acto, saca el sueldo del gasto mensual y deja a la persona sin empresa, con un roce más y algo menos de confianza hacia el dueño. Pide confirmación porque no se deshace.
- **(propuesta)** Se puede despedir a cualquiera del equipo, incluida la jefa de RRHH (sin ella no hay informes).

## Propuestas del 13/12/2026 (pedidos de clientes, PR 6.1)

- **(propuesta)** Los pedidos llegan solos: el primero a los 20–60 minutos de crear la empresa y después uno cada 6 a 18 horas, con hasta 3 abiertos a la vez. Cada oferta vale 48 horas.
- **(propuesta)** Por ahora todos son envíos de Selene Minerales (a la Luna y, desde el 16/12, también de vuelta; ver más abajo), de 200 a 800 kg. Pagan 30.000 más 30 por kilo; al cobrar se descuenta el 10 % de impuesto automático.
- **(propuesta)** Aceptar exige una nave en el origen del pedido (la Tierra, salvo los de vuelta) y un piloto de tu empresa que no esté en otro viaje. La nave sale en el acto y tarda 72 horas.
- **(propuesta)** Al llegar se entrega y se cobra. La nave descarga 12 horas y vuelve 72 horas más; el regreso todavía no tiene trayectoria dibujada. Al volver, nave y piloto quedan libres.

## Propuestas del 16/12/2026 (pedidos de ida y de vuelta)

Isidoro notó que todos los pedidos iban de la Tierra a la Luna: no era casualidad, el motor no podía generar otros. Su idea: la minera planifica sus envíos, así que el pedido de vuelta no depende de que la nave descargue; el cliente lo hace cuando quiere y a veces no hay.

- **Decidido por Isidoro (16/12/2026):** los pedidos de vuelta existen, son independientes de la descarga (el cliente los pide cuando quiere, por sorteo) y el diseño tiene que servir para más cuerpos que Tierra y Luna.
- **(propuesta)** Cada pedido tiene origen y destino. El cliente sortea la ruta con pesos; Selene Minerales pide 3 de cada 5 a la Luna y 2 de cada 5 de vuelta a la Tierra. El sorteo no mira dónde están las naves del dueño: puede haber pedidos que hoy no se pueden tomar.
- **(propuesta)** Aceptar exige una nave parada en el origen. Desde la Luna el piloto es el que ya viene a bordo (no se elige otro), la nave no sale hasta terminar de descargar el pedido anterior (12 horas) y deja de valer su regreso vacío.
- **(propuesta)** La vuelta tarda 72 horas, con trayectoria dibujada: es la ida recorrida al revés en el tiempo. Los pedidos de vuelta pagan igual que los de ida (30.000 más 30 por kilo) y llevan cargas de la minera (ilmenita, hielo, regolito, helio-3).
- **Provisorio (no es una regla del juego):** si la nave no toma un pedido de vuelta, hoy vuelve vacía a las 84 horas de llegar. Isidoro lo descartó (16/12/2026): el 84 no significa nada; cuándo vuelve la nave lo deciden el gerente de operaciones y el piloto (ver más abajo). Queda en el código solo hasta que existan esas decisiones, para que las naves no se queden varadas.
- **Decidido por Isidoro (16/12/2026):** cuándo vuelve una nave no es una regla del motor. Lo decide el gerente de operaciones (Tomás Aguirre) con el piloto: según haya o no carga esperando y las condiciones del espacio. El gerente también evalúa, acepta y confirma pedidos: el dueño no tiene que revisar todos.
- **Decidido por Isidoro (16/12/2026), principio general:** los miembros del equipo deciden como personas y no con reglas fijas; cada uno decide si resuelve solo, consulta al dueño, lo deduce de algo que dijo o delega. Si el gerente tiene una duda, se la plantea al dueño. Ver [vision.md](vision.md) (principio 6) y [agentes.md](agentes.md).
- Observación de Isidoro: en el playtest escribió a la piloto y Tomás no le habló nunca. Un gerente con iniciativa tendría que haberse presentado y avisado de los pedidos que maneja.
- **Para sumar un sitio** (Marte, una estación): agregarlo al tipo `Sitio` (`lugares.ts`), su ubicación y sus rutas a `rutas.ts`, y las rutas que piden los clientes en `pedidos.ts`.

## Propuestas del 13/12/2026 (detalle de la operación, PR 6.2)

- **(propuesta)** El margen estimado de un viaje es lo que paga el cliente menos el 10 % de impuesto, menos 6 días de alquiler de la nave y de sueldo del piloto (alquiler y sueldo mensuales divididos en 30).

## Propuestas del 13/12/2026 (eventos en viaje, PR 6.3)

- **(propuesta)** Cada viaje tiene un suceso sorteado entre el 25 % y el 75 % del camino: avería menor, tormenta solar (con aviso del control de tráfico orbital) o un pedido de Hana Okafor, de Selene Minerales, para hablar con el dueño.
- **(propuesta)** El mensaje lo manda el piloto (avería, tormenta) o Hana (cliente), por iniciativa propia, con la demora de señal de donde esté quien escribe.
- **(propuesta)** Por ahora los eventos solo informan: no cambian la carga, el costo ni la llegada. Las decisiones con plazo, costo y riesgo vienen en la 6.4.

## Propuestas del 13/12/2026 (decisiones con plazo, PR 6.4)

- **(propuesta)** La avería y la tormenta solar abren una decisión con dos opciones: una cara y segura, otra gratis y arriesgada. Avería: reparar en vuelo (4.000, riesgo 5 %) o seguir compensando (0, riesgo 35 %). Tormenta: blindar y reducir la marcha (6.000, riesgo 5 %) o mantener el rumbo (0, riesgo 30 %).
- **(propuesta)** El plazo es de 6 horas desde que te llega el mensaje. Si no respondés, rige la opción gratis y arriesgada.
- **(propuesta)** Si sale mal, el cliente descuenta el 15 % del pago de ese pedido por la entrega comprometida. No hay retrasos ni daños a la nave todavía.
- **(propuesta)** El gasto de la opción cara se registra como "reparación" en los movimientos de caja.

## Propuestas del 13/12/2026 (página de la nave, PR 6.5)

- **(propuesta)** Tocar una nave en Operaciones abre su página: matrícula con explicación (registro, tipo y número de orden), modelo, dónde está, misión actual con piloto y llegada, contrato de alquiler y mantenimiento.
- **(propuesta)** Por ahora no hay telemetría ni sistemas con desgaste: el mantenimiento figura "sin novedades". Es un lugar reservado para cuando la nave tenga estado propio.

## Decisión de Isidoro del 13/12/2026 (Tomás en el equipo)

- **Decidido por Isidoro:** Tomás Aguirre es gerente de operaciones de la empresa del jugador desde el inicio, como si siempre hubiera sido parte del equipo. Conserva su canal y su historial.
- **(propuesta)** Su sueldo es el común (6.000 por mes). Los mundos que ya existían lo reciben con la migración 3 → 4. Orbital Sur sigue existiendo como empresa simulada, sin gente propia por ahora.

## Propuestas del 13/12/2026 (pantalla Hoy, PR 7.1)

- **(propuesta)** Hoy muestra el parte de la jornada (hora de la Tierra, fecha del juego, caja y meses que alcanza, naves en viaje, pedidos abiertos), atajos a Operaciones y Canales, y las decisiones pendientes con la más urgente primero.
- **(propuesta)** Todavía no hay "día de operación" ni resumen de lo ocurrido mientras estabas ausente; queda para cuando haya historial para resumir.

## Propuestas del 13/12/2026 (avisos push, PR 7.2, parte servidor)

- ~~Solo avisan por push lo urgente: una decisión nueva y la caja en riesgo.~~ **Reemplazada el 16/12/2026** (ver más abajo).
- **(propuesta)** Tope de 5 avisos por día y horario de silencio de 23:00 a 08:00 en tu hora (la de tu perfil). ~~Lo que cae en silencio no se manda después.~~ **Reemplazada el 16/12/2026:** ahora lo que cae en silencio o en el tope espera en una cola y sale después.
- **(propuesta)** Texto de plantilla, sin IA. ~~Los avisos se agrupan por etiqueta (uno nuevo reemplaza al anterior).~~ **Reemplazada el 16/12/2026:** cada notificación lleva una etiqueta propia para que una no tape a otra; se agrupan en una sola notificación con varias novedades.
- **(propuesta)** Los tokens que FCM da por inválidos se borran solos.

## Propuestas del 13/12/2026 (avisos push, PR 7.2, parte PWA)

- **(propuesta)** La app tiene un service worker propio que precarga la app y muestra los avisos. Tocar un aviso abre la app en la pestaña que corresponde (por ejemplo Hoy para una decisión).
- **(propuesta)** En Hoy hay una sección "Avisos" con un botón para activarlos en ese dispositivo. En iPhone explica cómo instalar la app en la pantalla de inicio (hace falta iOS 16.4 o más).
- La clave pública de Web Push se generó el 13/12/2026 en la consola de Firebase (Cloud Messaging) y está en `CLAVE_VAPID` de `apps/pwa/src/firebase.ts`. Es pública, no un secreto.

## Propuestas del 13/12/2026 (primera sesión, PR 8.1)

- **(propuesta)** La empresa nueva arranca en fase "inducción": sin piloto, con Marina Soler (RRHH) y Tomás Aguirre (gerente de operaciones) ya en el equipo.
- **(propuesta)** En la inducción los candidatos a un aviso llegan en minutos (cada uno entre 1 y 2 minutos del anterior, el primero entre 1 y 2 minutos del aviso). Fuera de la inducción siguen los tiempos reales.
- **(propuesta)** Al minuto de crear la empresa llega un primer envío fácil: 250 kg de víveres para la base, 45.000 de pago y una semana para aceptarlo.
- **(propuesta)** La inducción termina al aceptar ese primer envío: desde ahí todo corre en tiempo real y el viaje dura lo que tiene que durar.
- **Reemplazado (Isidoro, 29/12/2026):** el cartel "Primeros pasos" de Operaciones se sacó. Cuando llega un candidato o falta algo, el miembro que corresponda te escribe por el chat con sus palabras (como cualquier otro hecho que pide tu decisión); el aviso push de candidato nuevo abre Canales.
- **Pendiente:** que la IA arme la plantilla de la empresa a partir de tu descripción y que Marina se presente con un mensaje propio. Las empresas que ya existían (como la tuya) no cambian.

## Propuestas del 13/12/2026 (ecosistema generado por IA, PR 8.2)

- **(propuesta)** Al crear la empresa, la IA inventa tres nombres: la empresa de transporte orbital, la empresa minera cliente y su jefa de planta. Los números (capital, sueldos, pagos, impuestos) los sigue poniendo el motor, así la economía cierra igual en todos los mundos.
- **(propuesta)** Si no hay IA, no hay cupo, falla, tarda de más o devuelve algo inválido o repetido, los nombres salen de una lista a mano, elegidos por la semilla del mundo. Cuesta una llamada a la IA por partida nueva.
- **(propuesta)** Los mensajes y pedidos usan los nombres del mundo (la clienta ya no es siempre Hana Okafor de Selene Minerales). Los mundos que ya existían conservan los suyos.
- **Pendiente:** las caras (retratos) de las personas; por ahora no hay imágenes en el juego.

## Propuestas del 13/12/2026 (plantilla de rubro con IA, PR 8.3)

- **(propuesta)** Catálogo cerrado de módulos de Operaciones: mapa orbital, trayectoria, grilla de bahías, diagnóstico, producción, inventario, cartera, telemetría y línea de tiempo.
- **(propuesta)** Al crear la empresa se guarda una plantilla: cómo se llaman los trabajos y los activos, qué módulos usa y qué tipos de trabajo hay. Los tres rubros hechos a mano salen de una tabla, sin gastar IA. Cualquier otro rubro lo arma la IA; el servidor descarta módulos fuera del catálogo y repetidos, y si no queda nada usable usa una plantilla genérica.
- **(propuesta)** Por ahora la plantilla solo se muestra en Operaciones ("Tu rubro"). Dibujar cada módulo y confirmar o ajustar la plantilla con el jugador queda para después; solo logística es jugable.

## Propuestas del 13/12/2026 (pulido, PR 8.4 parte 1)

- **(propuesta)** Sin conexión la app muestra un aviso y sigue mostrando lo último leído (caché local de Firestore). Los comandos no se encolan: si no hay red, el error lo dice y se reintenta a mano.
- **(propuesta)** Los errores se explican en castellano sin detalles técnicos; los mensajes que escribe el servidor para el jugador (por ejemplo "No alcanza la caja") se conservan.
- **Pendiente:** tablero de costo de IA (los usos ya se guardan como anexos `uso-ia`) y playtest de una semana.

## Propuestas del 13/12/2026 (pulido, PR 8.4 parte 2: costo de IA)

- **(propuesta)** Cada llamada lograda a la IA suma tokens y tiempo al contador del día (`usuarios/{uid}/usoIA/{día}`). Cada persona lee el suyo; escribe solo el servidor. El tablero está en `#diagnostico`: llamadas, tokens y costo estimado de los últimos 7 días con uso.
- **(propuesta)** El precio por millón de tokens es una constante estimada (`PRECIO_POR_MILLON`); la cuenta real es la de facturación de Google Cloud. Hay que verificarla contra la tarifa vigente.

## Arreglo del 13/12/2026 (encontrado en el playtest)

- El mundo solo se ponía al día al abrir la pestaña Operaciones; como la app abre en Hoy, los candidatos, pedidos y pagos no avanzaban hasta entrar ahí. Ahora se pone al día al abrir la app (cualquier pestaña) y al volver a primer plano, como mucho una vez por minuto.
- **Corrección (verificada el 13/12/2026 en Cloud Scheduler y en los registros):** sí hay reloj en el servidor. `motorProgramado` corre cada 10 minutos desde el PR 36, sin errores, y avanza los mundos con eventos vencidos (por ejemplo, a las 17:21 hizo llegar los candidatos de piloto). Lo que fallaba era solo el avance al abrir la app, ya corregido. El mundo avanza hasta con la app cerrada, con una demora de hasta 10 minutos; se hiberna a los 3 días sin abrirla.

## Propuestas del 13/12/2026 (candidatos, tras el playtest)

- **(propuesta)** Botón "Descartar" por candidato, con confirmación: el candidato sale de la lista, no cuesta nada y no se puede deshacer. Si se descartan todos, se puede publicar otro aviso del mismo puesto.
- La lista de avisos solo muestra los abiertos; antes quedaba "Piloto 3 de 3 candidatos" después de contratar.
- **Decidido por Isidoro (13/12/2026):** para cerrar el MVP el juego se enfoca en el ejemplo de logística. Los otros rubros (la plantilla de IA solo cambia nombres y módulos; el primer pedido sigue siendo de víveres) se ven después.

- **(propuesta)** La jefa de RRHH recibe en su contexto de IA la lista de candidatos del jefe: nombre, puesto, sueldo pedido y el informe que ya escribió de cada uno (o que todavía no se lo pidieron). Nunca los rasgos ni los defectos ocultos. Los demás personajes no ven esa lista.

- **(propuesta)** Primera sesión: al crear la empresa, Marina deja un mensaje propio en su canal (se presenta y explica que hay que publicar un aviso de piloto). Al aceptar el primer envío, el piloto escribe que despegó y en cuántos días llega (el gancho). Los dos textos son fijos, sin IA.

- **Decidido por Isidoro (13/12/2026):** en Diagnóstico hay un botón que manda un aviso push completo de prueba (título, texto, imagen y enlace), con un código al azar al lado para reconocerlo. Sale por el mismo camino que los avisos reales (FCM, service worker), sin horario de silencio ni tope diario.

## Decidido por Isidoro (16/12/2026): avisos push de todo lo importante que no viste, en cola y agrupados

- **Decidido por Isidoro:** se avisa por push **todo lo importante que todavía no viste**, no solo las decisiones. Si hay más para avisar de lo que permite el tope, **no se pierde ni se manda de a uno**: se encola y sale en **una sola notificación** que puede traer varias novedades.
- Qué avisa (**propuesta** de la lista): decisión nueva, caja baja, mensaje de una persona (de iniciativa propia o respuesta a lo que escribiste), candidato nuevo, pedido nuevo y pedido entregado. No avisa lo que es solo historia: movimientos de plata, resúmenes de ausencia y naves que vuelven.
- **(propuesta)** "Ya lo viste" = abriste la app después de que apareciera. Un mensaje que viaja con demora de señal se avisa **cuando llega**, no cuando se escribe.
- **(propuesta)** Tope de 5 notificaciones por día (el diseño original en `arquitectura-backend.md` hablaba de 4; queda 5 como estaba en el código), al menos 15 minutos entre una y otra y silencio de 23:00 a 08:00 en tu hora. Lo que no sale por eso espera en la cola: el servidor la revisa al entrar algo nuevo y cada 10 minutos (el mismo reloj de `motorProgramado`), así que un aviso puede demorar hasta unos 10 minutos más allá del intervalo.
- **(propuesta)** Una notificación con una sola novedad muestra esa novedad; con varias, "N novedades en tu empresa" y un resumen corto ("Candidato nuevo ×3 · Marina te escribió"). Al tocarla abre la pestaña de la novedad (o Hoy si son de varias).
- **(propuesta)** Cada ítem de la bandeja de salida guarda cómo terminó (`resultado`: `enviado`, `visto`, `sin-dispositivos`, `no-avisa`, `fallo-fcm`) y, al enviar, cuántos dispositivos aceptaron y los códigos de error de FCM, para poder diagnosticar desde la consola.

## Propuestas del 17/12/2026 (memoria de los miembros, paso 1 de la implementación)

Primer paso del plan para que los miembros decidan como personas: solo el contenedor, sin cambiar cómo se comporta el juego.

- **(propuesta)** Las memorias viven aparte de `Persona`, en `mundo.memorias[personaId]` (ausente en los mundos anteriores: se lee como vacío, sin migrar). Así se les puede poner tope y no se infla la ficha de la persona.
- **(propuesta)** Cada dato tiene clase (`criterio`, `recuerdo`, `postura` o `costumbre`), el texto original (lo que lee la IA), una `estructura` opcional con lo que el motor puede leer, de dónde salió (el dueño en un chat, un lineamiento, el propio miembro o un valor por defecto), desde cuándo vale y si vence. Un dato con el mismo id reemplaza al anterior: así se corrige.
- **(propuesta)** Topes: 40 datos por miembro, 300 caracteres por texto y 8 claves de estructura. Al llenarse se descartan primero los vencidos y después el más viejo que no sea un criterio; los criterios (lo que dijo el dueño) se pierden al final.
- **(propuesta)** Para resolver choques: primero lo último que dijo el dueño en un chat, después un lineamiento de la empresa, después lo que concluyó el miembro y al final lo que viene por defecto.
- Todavía no se usa en ninguna decisión ni se muestra en la app. Falta definir el vocabulario de `estructura` a medida que el motor lo necesite.
## Escala de prioridades de lo que pasa en la empresa (charla del 16/12/2026, sin implementar)

- **Decidido por Isidoro:** el jugador se entera siempre de lo que resuelve el equipo; lo que cambia según la prioridad es **por dónde le llega**. Lo de baja prioridad puede enterarse recién al abrir la app.
- **Decidido por Isidoro:** hay una escala de prioridades. Cuatro niveles (los nombres y qué cae en cada uno son propuesta): **emergencia** (algo se rompe ahora y no espera, como una nave en peligro), **urgente** (plazo corto y consecuencias), **decisión** (te toca elegir, pero hay tiempo) e **informativo** (algo que ya resolvió el equipo).
- **Decidido por Isidoro:** la **emergencia se saltea el tope diario y el horario de silencio** de los avisos push.
- **Decidido por Isidoro:** la prioridad **la propone el miembro que decide**, según su personalidad y el tamaño del riesgo; no la fija el motor por reglas. Es el mismo principio de [agentes.md](agentes.md): un gerente cauto avisa más, y si acepta algo que compromete la caja, él mismo lo sube.
- **Decidido por Isidoro:** lo informativo va en un **parte en Hoy**, con lo que pasó mientras no estabas, y no mezclado con las novedades.
- **(propuesta)** El motor pone un **piso**: ciertos hechos (por ejemplo caja en riesgo o una nave en peligro) no pueden quedar por debajo de cierto nivel, para que un miembro no pueda esconder algo grave.
- **(propuesta)** Urgente sale por push respetando el silencio; decisión aparece en Hoy y puede entrar en la notificación agrupada; informativo no sale por push. La prioridad ordena la cola de avisos que ya existe (tope de 5, 15 minutos entre avisos, silencio de 23:00 a 08:00).
- Pendiente: cómo se lleva el parte (¿por día?, ¿hasta cuándo se guarda?, ¿qué cuenta como "visto"?) y cómo se combina con el "día de operación" que todavía no existe.

## Cómo deciden los miembros del equipo (charla del 16/12/2026, sin implementar)

Sigue el principio de que los miembros deciden como personas y no con reglas fijas (ver [vision.md](vision.md) y [agentes.md](agentes.md) si ya están mergeados desde el PR #85).

- **Decidido por Isidoro:** lo que el dueño le dice a un miembro depende de cuánto lo diga. Dicho a uno en un chat, queda en la memoria de ese miembro (los demás se enteran solo si él se lo cuenta). Cargado como lineamiento de la empresa ([idea 7](ideas.md)), lo conocen todos los miembros que corresponda.
- **Decidido por Isidoro:** la confianza (y con ella la autonomía) de un miembro crece con las dos cosas: con **lo que pasa** (si acierta, si hay problemas) y con **cómo lo trata el dueño** (le da lugar, lo escucha, no lo corrige).
- **Decidido por Isidoro:** la decisión sale del **motor**, a partir del perfil del miembro y de los criterios que ya tiene guardados; la IA solo redacta lo que se decidió, con la manera de hablar de cada uno. Así un miembro decide siempre igual ante lo mismo, se puede probar y casi no gasta IA.
- **Decidido por Isidoro (variante):** lo que el dueño le dice a un miembro en un chat lo interpreta la IA **una sola vez** y se guarda como criterio estructurado en el perfil de ese miembro (por ejemplo, "pedidos chicos: aceptar solo"); desde ahí lo aplica el motor. La IA vuelve a decidir solo cuando ningún criterio cubre el caso y hay una duda real, o cuando el dueño va a leer la respuesta.
- **(propuesta)** El perfil liviano de un miembro tiene rasgos como qué tan prudente es, cuánto consulta y cuánto riesgo banca, y un límite de autonomía que sale de su puesto y de la confianza que tiene. Un gerente nuevo consulta todo; uno con historia resuelve solo hasta cierto punto.
- **(propuesta)** Cuando un miembro resuelve solo, el dueño se entera siempre, con la prioridad que él mismo propone (ver la escala de arriba).
- **Decidido por Isidoro:** los criterios son **libres**, no un catálogo cerrado: lo que el dueño dice lo interpreta la IA, sin limitarse a una lista de reglas posibles.
- **Decidido por Isidoro:** lo que el motor no puede aplicar (por ejemplo "fijate con este cliente, me falló una vez") el miembro **lo guarda como recuerdo** y se lo tiene presente cuando corresponde; recién ahí entra la IA. Lo que sí se puede volver condiciones sobre datos concretos (monto, cliente, ruta) lo aplica el motor.
- **Decidido por Isidoro:** los criterios y recuerdos de un miembro **no se ven**: no hay en la app una lista de lo que "tiene presente". El dueño lo descubre por cómo se comporta, como con una persona de verdad.
- **Decidido por Isidoro:** los criterios se corrigen hablando con el miembro, y **lo último que dijo el dueño manda**, salvo que el miembro lo discuta según su personalidad (un cauto puede pedir que se lo confirmen; uno terco puede seguir haciendo lo de antes).
- **Decidido por Isidoro:** un recuerdo no dispara IA en cada decisión. La primera vez la IA lo sopesa y deja una **postura corta** guardada (por ejemplo "con este cliente, pedir confirmación al dueño"); desde ahí la aplica el motor. La IA vuelve a entrar solo cuando pasa algo nuevo (un incidente con ese cliente, algo que dice el dueño, o mucho tiempo). **(propuesta)** Como red de seguridad, un tope de consultas de IA por día para cada miembro: pasado el tope decide el motor con su perfil y, si duda, consulta al dueño.
- **Decidido por Isidoro (17/12/2026):** cada miembro (y, más adelante, la empresa) tiene un **objeto de configuración persistente** donde se guardan como datos sus criterios, sus recuerdos y posturas y también **sus costumbres de trabajo**, como cada cuánto reporta, qué tan largo y con qué forma. Nada de eso es fijo: arranca según su personalidad y puesto y lo va moldeando el dueño en el trato diario ("no me mandes informes tan largos"), y puede cambiar. El motor lee esos datos; la IA solo redacta.
- **Decidido por Isidoro (17/12/2026):** por eso el **parte** no es una funcionalidad con reglas fijas sino un hábito de un miembro: lo informativo llega a Hoy, pero la forma, la frecuencia y el largo dependen de quién lo manda y de cómo lo moldeó el dueño (un mensajito diario corto, un informe completo, otra cosa). Puede haber más de uno (por ejemplo operaciones y gente).
- **(propuesta)** Orden cuando dos cosas chocan: lo último que dijo el dueño, después el criterio del miembro, después el lineamiento de la empresa, después el valor por defecto de su personalidad. Cada dato guarda de dónde salió, desde cuándo vale y si vence. Debe haber un valor por defecto mínimo (un mensaje corto por jornada) para que un jugador nuevo no tenga el parte vacío.
- Pendiente: la forma concreta del vocabulario que el motor entiende para las costumbres (frecuencia, largo, nivel de detalle, canal); lo que no entra queda como recuerdo.


## Propuestas del 17/12/2026 (Tomás decide pedidos y regresos, paso 2 de la implementación)

Primer uso real de "los miembros deciden como personas". Se apoya en los pedidos de ida y vuelta (#85) y en el contenedor de memoria (#88). Todo lo de abajo es **(propuesta)**, salvo el principio, que ya está decidido arriba (16/12).

- **(propuesta)** Si la empresa tiene gerente de operaciones, es él quien mira cada pedido nuevo (tarda de media hora a tres horas y media, menos si es disciplinado) y decide: lo acepta con una nave y un piloto libres, se lo consulta al dueño, o lo deja abierto si todavía no puede cumplirlo (lo vuelve a mirar cada 6 horas mientras siga vigente). El dueño puede seguir aceptando pedidos él mismo. Sin gerente decide el dueño, y en la primera sesión (inducción) también.
- **(propuesta)** Qué lo hace consultar o resolver solo: primero lo que el dueño le dejó dicho (criterio guardado en su memoria: "decidí solo", "consultame siempre", "hasta tal monto resolvé vos"); sin instrucciones, su personalidad. Se anima más el ambicioso y el poco cauteloso, un poco más el que confía en el dueño; compara eso con la importancia del pedido (lo que paga) y con un poco de azar, así el mismo gerente no duda siempre igual.
- **(propuesta)** Qué entiende el motor de los criterios (vocabulario mínimo, que después la IA llena al interpretar lo que el dueño dice): `autonomia` (`decide-solo` o `consulta-siempre`) y `pagoMaximoSinConsultar`.
- **(propuesta)** El regreso de las naves ya no es fijo a las 84 horas. Cuando una nave termina de descargar en la Luna, el gerente decide si espera una carga de vuelta o la manda vacía. Cuánto espera depende de su paciencia (de 6 a 72 horas; más el ambicioso y el poco cauteloso). Si tiene poca disposición a decidir solo, le pregunta al dueño una vez por estadía y mientras tanto sigue esperando por su cuenta. Mandarla vacía sigue tardando 72 horas (sin trayectoria dibujada). Sin gerente, la nave vuelve apenas descarga: es provisorio.
- **(propuesta)** Lo que resuelve sale como aviso informativo (`resolvio-un-miembro`) y lo que consulta como decisión (`consulta-de-miembro`, que sí avisa por push respetando el tope y el silencio). Los informativos todavía no se muestran en la app: eso es el paso 3 (escala de prioridades y parte).
- **Todavía no está:** que el dueño pueda contestar una consulta hablando con el miembro (paso 4); que el piloto aporte las condiciones del espacio (falta el clima espacial, idea 9); que la confianza y la autonomía crezcan con los resultados.
- **Para charlar:** con el gerente trabajando, la empresa gana plata sin que el dueño haga nada. Es consecuencia directa del principio, pero cambia el equilibrio de la economía (en los tests, un mes sin tocar nada pasó de perder plata a ganarla). Hay que decidir si se ajustan los pagos, los costos o las demoras.

## Propuestas del 17/12/2026 (prioridades y parte, paso 3 de la implementación)

Lo decidido el 16/12 (escala de cuatro niveles, la propone el miembro, la emergencia salta el tope y el silencio, lo informativo va al parte y se ve al abrir la app) ya está en el código. Lo que sigue es **(propuesta)**.

- **(propuesta)** Qué prioridad lleva cada aviso que no la trae: la caja baja es urgente; las decisiones, las consultas de un miembro, los mensajes, los candidatos y los pedidos siguen avisando como antes (nivel "decisión"); lo que un miembro resuelve y sus partes son informativos; lo desconocido, también. Si quien avisa propone otra, manda esa.
- **(propuesta)** Una emergencia sale ya, sola, sin esperar el silencio ni el tope del día, y no cuenta en él. Lo demás de la cola sigue sus reglas. En una notificación con varias novedades, lo más urgente va primero. El freno contra un miembro que proponga "emergencia" por cualquier cosa está decidido el 18/12 (ver más abajo).
- **(propuesta)** Lo informativo nunca suena. Se guarda en los partes de la empresa y se lee en Hoy, en la sección "Tu equipo": arriba lo que pide tu atención (por urgencia), abajo los partes, del más nuevo al más viejo.
- **(propuesta)** Parte por defecto: Tomás manda un resumen corto por día (qué entregó y cobró, y lo que queda pendiente). Cada cuánto lo manda es una costumbre suya que el dueño puede moldear: la clave `parteCadaHoras` (de 1 a 168; 0 = no manda). Lo que el parte dice, por ahora, sale de una plantilla; más adelante la IA lo redacta con su voz y su nivel de detalle.
- **No está todavía:** que la costumbre se pueda moldear hablando con el miembro (paso 4); partes de otros miembros y distintos tipos de parte; los avisos de lo resuelto durante una ausencia de más de 7 días (ese avance se resume y no guarda los partes de ese período).

## Propuestas del 17/12/2026 (lo que le decís a un miembro queda, paso 4 de la implementación)

Lo decidido el 16/12 (lo que le decís a un miembro queda en su memoria; los criterios son texto libre que la IA interpreta una vez; lo que el motor no puede aplicar queda como recuerdo; no se ve en la app; lo último que dijiste manda) ya funciona en el chat. Lo que sigue es **(propuesta)**.

- **(propuesta)** La IA, al contestar, puede proponer tres cosas nuevas, y el motor las valida como cualquier propuesta: `guardar-criterio` (algo que el motor sabe aplicar: `autonomia` "decide-solo" o "consulta-siempre" y/o un `pagoMaximoSinConsultar`), `cambiar-costumbre` (hoy, cada cuántas horas manda su parte; 0 = no manda) y `guardar-recuerdo` (todo lo demás que valga la pena recordar). Una propuesta inválida se descarta sola con su motivo, sin cortar la respuesta ni las otras propuestas.
- **(propuesta)** Lo guardado figura como "lo que dijo el dueño en un chat", que es lo que más pesa en un choque; lo mismo dicho de nuevo reemplaza lo anterior de lo mismo. Solo se guarda lo que le decís a tu propio equipo, no a contactos de otras empresas.
- **(propuesta)** Cada miembro sabe lo que ya le pediste: en cada conversación se le pasan, en texto, hasta ocho cosas (las que más pesan y las más nuevas). Nunca la estructura que lee el motor.
- **(propuesta)** "Discrepar según su personalidad": se resuelve con la voz, no con una regla. Si lo que pedís no va con la forma de ser del miembro, puede decírtelo y no proponer nada: entonces no se guarda. El motor no frena un pedido por su cuenta.
- **Límite conocido:** el motor no puede comprobar que la IA haya entendido bien lo que dijiste; un malentendido (o una IA que se invente un pedido) se guardaría como si fuera tuyo. El alcance es chico, porque hoy solo mueve si Tomás acepta pedidos solo o cada cuánto te escribe, pero conviene mirarlo.
- **No está todavía:** pesar los recuerdos con la IA para formar una postura duradera; corregir un criterio con una orden explícita en vez de decírselo otra vez.

## Propuestas del 17/12/2026 (hábitos de comunicación y tope de IA por miembro, paso 5 de la implementación)

Aplica lo decidido el 17/12 (las costumbres de trabajo son datos del miembro que el dueño va moldeando en el trato diario) y la red de seguridad de IA propuesta el 16/12. Lo que sigue es **(propuesta)**.

- **(propuesta)** Segunda costumbre que el dueño puede moldear: el **largo del parte** (`largoDelParte`): `breve` (una línea: "2 entregas, 80.000 créditos cobrados."), `normal` (el resumen de siempre, por defecto) o `completo` (el normal más el detalle de cada pedido en viaje, hasta cinco). Se pide hablando ("no me mandes informes tan largos" → la IA propone `cambiar-costumbre` con `largoDelParte`). La frecuencia y el largo se guardan por separado: decir una no pisa la otra, y de cada una vale lo último que dijiste.
- **(propuesta)** El largo lo decide el motor al armar el parte (viaja en los datos del parte); el texto sigue saliendo de plantilla. Cuando la IA redacte los partes en la voz de cada miembro, recibe ese largo como instrucción.
- **(propuesta)** **Tope de IA por miembro:** 20 llamadas por día para cada miembro del equipo, además del tope de 100 por jugador que ya existía. Pasado el suyo, ese miembro contesta con la plantilla del motor y los demás siguen con IA; si la llamada falla o no hay cupo del jugador, el cupo del miembro se devuelve. Hoy la IA solo se usa en el chat con un miembro y en el informe de RRHH; las decisiones (pedidos, naves, partes) las toma el motor sin IA.
- **No está todavía:** otros hábitos (nivel de detalle por tema, canal), que los partes los redacte la IA en la voz del miembro, y pesar recuerdos con la IA para formar una postura duradera. El freno contra la "emergencia" por cualquier cosa se decidió el 18/12.


## Posturas, historial y lectura (charla del 18/12/2026)

Esto sale de una charla por voz con Isidoro. Lo que dijo y confirmó está marcado como decidido; el resto es **(propuesta)** hasta que él lo confirme. Todavía no hay código de esto.

### Qué es una persona hoy (para ubicar las piezas nuevas)
- **Decidido por Isidoro (18/12/2026):** el contenedor de criterios, costumbres, recuerdos y posturas **sigue llamándose "memoria"**. No se renombra ("legajo" ya es el nombre de la ficha pública que ve el jugador en `empresas/{e}/legajos/{id}`).
- Una persona son: la **ficha del motor** (identidad, 4 rasgos y defectos ocultos, relación con cada empresa), la **memoria** (`mundo.memorias[personaId]`, aparte de la ficha) y, nuevo, el **historial** (propuesta, más abajo). Lo que apunta a la persona desde afuera no es parte de ella: el sueldo vive en las finanzas de la empresa, la agenda son eventos que la mencionan y la nave guarda quién es su piloto. La conversación y su cupo de IA viven fuera del motor.

### Posturas
- **Decidido por Isidoro (18/12/2026):** un miembro puede tener **muchas posturas**, y hay **familias de posturas** (decisiones sobre pedidos, comunicación, riesgo, gente, plata). Las familias **no pueden ser código nuevo cada vez**: tienen que ser **datos** que un intérprete genérico del motor lee, dentro de un catálogo cerrado de condiciones y acciones, **muy genéricas** para que las reglas no se multipliquen.
- **Decidido por Isidoro (18/12/2026):** cuando un miembro se topa con algo que ninguna familia cubre, la IA **lo detecta y lo guarda para procesarlo después, fuera del juego**. La bandeja es **global** (para ver patrones), **abstracta y anónima**: una descripción corta de un catálogo de campos, sin conversaciones, nombres, montos ni vínculo con el mundo o el jugador; solo cuenta cuántos mundos distintos pidieron lo mismo. Mientras tanto queda como recuerdo común.
- **(propuesta)** El molde de una postura: a qué se aplica (cliente, ruta o rango de monto), qué cambia (nivel de consulta, umbral de monto o prioridad del aviso), de dónde salió y hasta cuándo vale, con revisión si pasa algo nuevo. Nunca puede pasar el límite duro de plata del motor. Si dos chocan, gana la más específica y, si empatan, la más prudente. Tope de posturas por miembro; las vencidas se descartan solas.
- **(propuesta)** Se arranca con **una sola familia implementada** (pedidos) pero con el molde pensado para sumar otras. Regla de oro para el catálogo: una condición o acción nueva entra solo si sirve para varias familias distintas; si sirve para un solo caso es un parche y se resuelve combinando lo que ya hay o como recuerdo. Tope de piezas en el catálogo. Las definiciones nuevas las revisan Isidoro y Claude fuera del juego, antes de que el motor las lea.
- **(propuesta)** Las posturas se forman de dos maneras: por lo que el dueño dice (ya existe, vía criterios) y por la **lectura** del historial (más abajo).

### Historial de resultados
- **Decidido por Isidoro (18/12/2026):** falta un historial de lo que le pasó a cada miembro; con él la confianza y la autonomía crecen con los resultados. Los contadores tienen que servir **para cualquier miembro**, no solo para Tomás.
- **(propuesta)** Pieza propia por persona (`mundo.historiales[personaId]`, ausente = vacío), aparte de la memoria: la memoria la moldea el dueño hablando; el historial lo escribe **solo el motor**, nunca la IA, en el momento en que procesa el evento. Cada hecho lleva tres datos: **clase** (acierto, error, consulta, aviso del dueño…), **área** (pedidos, gente, mantenimiento…; sale del puesto y de lo que hacía) y, si corresponde, **sujeto** (un cliente, una ruta). Los contadores son una tabla clase × área × sujeto. Un área nueva es una etiqueta, no código. Cómo se califica un evento como acierto o error se declara **una vez por tipo de evento**, no por miembro.
- **(propuesta)** Dos capas para respetar el libre albedrío. (1) Al anotar un hecho, la confianza se mueve de forma determinística **ponderada por los rasgos** (un cauteloso baja mucho con un error y sube poco con un acierto; un ambicioso al revés). (2) Cada tanto, la **lectura**: la IA lee la memoria, los rasgos y los hechos nuevos, y **propone** una postura o un ajuste de relación; el motor la valida como cualquier propuesta y cuenta contra el tope de IA del miembro.
- **Decidido por Isidoro (18/12/2026):** la lectura corre **cada tanto de tiempo**, no por evento.
- **(propuesta)** Para que no crezca sin fin: una marca de hasta dónde se leyó; la lectura siguiente mira la memoria tal como quedó más los hechos desde la marca. Los hechos ya leídos se borran, **los contadores no**. Solo corre si hay hechos nuevos: una vez por semana real y con al menos tres hechos. Si la IA falla o no hay cupo, la marca **no avanza**.
- **(propuesta)** Cuándo se equivoca el miembro no lo decide el motor solo: lo que el dueño le diga en el chat queda como recuerdo y lo interpreta la persona según cómo es.

### Riesgos vistos antes de implementar (todos para resolver al diseñar el paso)
1. **Tamaño del mundo.** El mundo es un solo documento (límite de 1 MiB; la prueba de carga de CI falla a los 300 KB). Los contadores por sujeto (un cliente, una ruta) tienen cardinalidad abierta: hace falta un tope de claves con descarte, como el de la memoria, y sumar el historial a esa prueba de carga.
2. **Mala suerte contada como error.** Parte de lo que sale mal es azar del motor (por ejemplo `salioMal` en las decisiones). Si todo cuenta igual, se castiga al miembro por la suerte. Conviene anotar la clase aparte o con menos peso.
3. **Deriva de la confianza.** Una racha puede llevar la confianza al tope en pocos hechos y, con ella, más autonomía y más hechos: un círculo que se acelera. Hace falta un tope de movimiento por período y por hecho, además del paso máximo que ya tiene `ajustarRelacion`.
4. **Errores que se arrastran.** Si cada lectura se apoya en el resumen de la anterior, un malentendido se agranda. Lo frenan los contadores (verdad objetiva), el vencimiento de las posturas y la validación del motor.
5. **La IA se llama desde un evento, no desde un comando.** El motor es puro y no llama a la IA: el evento de lectura solo deja una salida pendiente y la procesa la capa de funciones, fuera de la transacción, y aplica propuestas y marca de lectura **juntas y de forma idempotente** (el reloj de `motorProgramado` corre cada 10 minutos y puede repetir).
6. **Gasto en mundos inactivos.** La lectura no puede correr en mundos hibernados (3 días sin abrir la sesión) ni quemar el cupo del jugador mientras no juega.
7. **Economía.** Más confianza y autonomía significa que la empresa gana más sin que el dueño intervenga; sigue pendiente mirar el balance antes de ajustarlo.
8. **Bandeja global.** Antes de juntar nada hay que definir el catálogo de campos permitidos y avisarlo en los términos de uso; mientras no exista, los casos no cubiertos solo quedan como recuerdo.

## Historial de resultados (paso 6 de la implementación, 18/12/2026)

Implementa la parte determinística del historial hablado el 18/12 (ver "Posturas, historial y lectura"). Lo decidido por Isidoro: contadores genéricos para cualquier miembro, y que los hechos claros se cuenten como acierto o error y los dudosos se anoten aparte o se ignoren. Lo demás es **(propuesta)**. La lectura con IA **todavía no existe**.

- **(propuesta)** Pieza nueva `mundo.historiales[personaId]` (ausente en los mundos anteriores = vacío), aparte de la memoria. La escribe solo el motor, en el momento de procesar el evento. Cada hecho tiene **clase** (acierto, error, dudoso), **área** (etiqueta abierta: pedidos, gente…) y **sujeto** opcional (un cliente). Guarda contadores clase × área, contadores clase × área × sujeto y los últimos diez hechos.
- **(propuesta)** Topes: 40 claves de totales, 60 de sujeto (al llenarse sale la de menos hechos, y si empatan la de clave menor) y 10 hechos recientes. Los contadores nunca se pierden por los hechos recientes. El peor caso lleno ocupa menos de 10 KB por miembro; con 40 miembros llenos serían unos 400 KB, más de los 300 KB que el diseño pide mirar para un mundo, así que si el mundo crece conviene guardar los historiales en documentos aparte.
- **(propuesta)** Quién se lleva el resultado: el pedido recuerda quién lo aceptó (`decididoPor`). Si lo aceptó un miembro, el hecho es suyo; si lo aceptó el dueño, no se le anota a nadie.
- **(propuesta)** Qué cuenta hoy: un pedido aceptado por el gerente que **llega y se cobra** es un **acierto claro** suyo con ese cliente (no mide la ganancia: el motor todavía no calcula el costo de cada pedido). Un pedido que **vence abierto** es **dudoso** (puede ser falta de nave, de respuesta del dueño o del gerente). Hoy **no hay ningún error claro**: lo que sale mal por avería o tormenta es azar y las decisiones las resuelve el dueño. La clase `error` y su efecto existen y están probados, pero ningún evento los dispara todavía (ver "Errores claros", más abajo).
- **(propuesta)** Cómo lo vive cada persona: un acierto sube la confianza `0,02 × peso` y un error la baja `0,04 × peso`; el peso va de 0,5 a 1,5 según los rasgos (el cauteloso sube poco con un acierto y baja mucho con un error; el ambicioso, al revés). Los dudosos no mueven nada. **Tope:** el historial no sube la confianza por encima de 0,6 (más arriba solo la mueve el trato del dueño) y nunca la baja por un acierto.
- **Riesgo conocido:** como todavía no hay errores claros, hoy el historial solo sube la confianza hasta ese tope. Es lo que Isidoro pidió ("la confianza crece con lo que pasa") pero conviene mirar, junto con el balance de la economía, qué tan rápido se llega.
- **No está todavía:** la lectura periódica con IA (marca de lectura, borrado de hechos leídos, una vez por semana con al menos tres hechos, sin correr en mundos hibernados), que la autonomía dependa de la confianza, errores claros, y que el historial llegue a la IA o a la app.

- **Cada hecho es de quien decidió (Isidoro, 18/12/2026):** el historial anota cada resultado a quien tomó la decisión, sin mirar el puesto, así que sirve igual para cualquier miembro. Un pedido que vence después de que el gerente consultó al dueño sin respuesta es un `dudoso` del gerente (el pedido guarda `consultadoA`); un pedido que vence sin que nadie decida nada (por ejemplo, sin nave libre) no es un hecho de nadie. Antes se le anotaba siempre al gerente de operaciones, y eso llenaba su historial de dudosos que no eran suyos.

- **Poda de pedidos viejos (Isidoro pidió "vamos con la poda", 18/12/2026; los 30 días los confirmó el mismo día, "los pedidos viejos no los necesitamos para nada por ahora"):** al llegar un pedido nuevo se sacan del mundo los pedidos vencidos o entregados hace más de **30 días**; los abiertos y en curso no se podan nunca. Como el id de un pedido era `ped-<cantidad + 1>` y al podar la cantidad baja, ahora el mundo guarda un contador (`contadorPedidos`) que nunca retrocede, así no se reutiliza ningún id. Al desaparecer del mundo, el sistema borra también su documento de Firestore y su huella. Los hechos del historial no se tocan (son contadores aparte).

- **Poda de decisiones resueltas (Isidoro, "seguimos con decisiones viejas", 18/12/2026; los 30 días los confirmó el mismo día):** al crearse una decisión nueva se sacan las **resueltas** hace más de **30 días**, contados desde su plazo; las abiertas no se podan nunca. No hace falta un contador: el id es `dec-<id del pedido>` y los ids de pedido no se reutilizan. La app solo muestra las abiertas, así que no cambia nada de lo que ve el jugador.

- **Limpieza diaria de avisos y anexos (Isidoro, "dale con los avisos y anexos", 18/12/2026; los números los confirmó el mismo día):** una función programada (todos los días 04:17, hora de Buenos Aires) borra los ítems ya **despachados** de la bandeja de salida con más de **30 días** y los **anexos** (movimientos, usos de la IA, novedades sueltas) con más de **90 días**; también los registros de **comandos** (la clave de idempotencia y su respuesta guardada) con más de **30 días**, porque un reintento legítimo ocurre en segundos o minutos (Isidoro lo confirmó el 18/12). No toca lo que sigue en cola, ni los documentos con ruta propia (mensajes de los canales, partes). Nadie los lee desde la app; solo sirven de historia y auditoría.

- **Pantalla de carga (Isidoro, 18/12/2026):** una consola que suelta líneas de a poco mientras la app arranca, con textos del mundo del juego (no del software) y **genéricos, que valgan para cualquier rubro** (nada de flotas, cargas ni "despertando"). Elegido el boceto A ("arranque de misión"). Las 10 líneas se reparten en **8 segundos en total** (una cada 0,8 s); si la app carga antes, la pantalla desaparece sin esperar. Propuesta mía, no pedida: no se dibuja nada los primeros 250 ms (para que una carga rápida no destelle) y a los 12 s sin cargar (confirmado por Isidoro) aparece "La señal tarda más de lo normal" con un botón para reintentar. Si falla la lectura del perfil se reintenta una vez y, si falla otra vez, se avisa sin cerrar la sesión. Una red de seguridad evita la pantalla en blanco si algo falla al dibujar. El diagnóstico muestra cuánto tardó cada paso del arranque.

- **Freno contra el abuso de "emergencia" (Isidoro aprobó las tres partes el 18/12/2026, con los números):** (1) una emergencia solo vale por un **motivo de una lista cerrada** que decide el motor (hoy solo `nave-en-peligro`; **Isidoro, 18/12/2026: la caja en cero es una urgencia, no una emergencia**: se ve a la mañana siguiente y no hace falta despertar al dueño, que puede tener muchas empresas; el nombre es propuesta): quien avisa lo declara en `emergenciaPor` y, si no está en la lista, el aviso **baja a "urgente"**: no se pierde, pero respeta el silencio y el tope. (2) Las emergencias tienen **su propio tope: 3 por día y una cada 30 minutos como mínimo**; lo que pase baja a "urgente". No cuentan en el tope de los avisos comunes. (3) Cada emergencia frenada queda registrada: un aviso en el log (`emergenciaFrenada`, con cuántas fueron por motivo y cuántas por tope) y el dato `emergenciasFrenadas` en el detalle de lo que se cerró. Hoy ningún miembro emite emergencias; el freno está para cuando lo hagan (otros miembros, partes escritos por la IA).
- **Pantalla de carga, aviso de demora (Isidoro confirmó los 12 segundos el 18/12/2026).**

## Posturas (paso 7 de la implementación, 18/12/2026)

Implementa lo decidido el 18/12: muchas posturas y familias **como datos**, no como código. Todo el detalle es **(propuesta)**.

- **(propuesta)** Una postura es un dato de la memoria (clase `postura`, origen `miembro`) con una estructura plana: la `familia`, condiciones (`cuando.*`) y acciones (`hace.*`). Tiene que cambiar al menos una cosa. Su id sale de a qué se aplica, así que decir lo mismo de nuevo la corrige en vez de acumular. Vence a los 30 días por defecto (entre 1 hora y 90 días).
- **(propuesta)** Las familias son definiciones en datos (`FAMILIAS` en `posturas.ts`) dentro de un catálogo cerrado: condiciones `igual`, `desde`, `hasta`; acciones `opcion` (ordenadas de más a menos prudente) y `numero` (con mínimo, máximo y cuál es el más prudente). El intérprete es uno solo y no conoce ninguna familia. Sumar una familia es sumar su definición y el lugar donde el motor arma el contexto y usa los efectos. Hasta 8 familias; una pieza nueva del catálogo entra solo si sirve para varias.
- **(propuesta)** Primera y única familia implementada: **pedidos**. Condiciones: cliente, ruta, pago desde, pago hasta. Acciones: nivel (consultar o aceptar solo), umbral de monto y prioridad del aviso cuando consulta (urgente, decisión o informativo; **nunca emergencia**). El umbral no puede pasar de 100.000 créditos, diga lo que diga quien lo proponga.
- **(propuesta)** Choques: gana la postura más específica (la que mira más condiciones) y, si empatan, la más prudente (consultar antes que aceptar solo; el umbral menor). Cada acción se resuelve por separado.
- **(propuesta)** Qué manda sobre qué: lo que dijo el dueño (criterio) gana sobre la postura, y la postura completa lo que el dueño no dijo y le gana a la personalidad. Por eso `criteriosDe` ahora lee solo criterios.
- **Cambia el comportamiento de Tomás:** si tiene una postura que aplica, ya la usa al decidir sobre un pedido. Todavía no hay forma de que se cree una (eso llega con la lectura, paso 8); hoy solo existen las que se carguen a mano en las pruebas.
- **No está todavía:** otras familias (comunicación, riesgo, gente, plata), tope de 12 posturas por miembro aplicado al guardar (llega con la lectura, que es quien las guarda), y la bandeja de casos no cubiertos.

## Lectura periódica con IA (paso 8 de la implementación, 18/12/2026)

Implementa lo decidido el 18/12 ("cada tanto, no por evento") con las propuestas que se escribieron. Todo el detalle es **(propuesta)**.

- **Cuándo toca.** Al gerente de operaciones del jugador le toca una lectura cuando tiene **3 hechos nuevos o más** y pasó **una semana** desde la última lectura (o desde su primer hecho, si nunca leyó; la semana no se reinicia porque los hechos recientes se renueven). Es una función pura del motor (`lecturaDebida`, `miembrosParaLeer`).
- **Quién la dispara.** No hay un evento nuevo: después de que el segundo plano avanza un mundo (el parte diario del gerente ya lo despierta todos los días), la pasada pide las lecturas que toquen, hasta 2 por mundo y por pasada. **Un mundo hibernado no se lee**, así que no gasta IA.
- **La marca.** El historial guarda `leidoHastaMs` (marca de lectura), `leidaEnMs` y `desdeMs`. Al cerrar una lectura se descartan los hechos leídos y **se conservan los contadores**. La marca nunca retrocede.
- **La IA y la transacción.** La IA se llama fuera de toda transacción (el motor sigue puro). El resultado se aplica con la unidad de trabajo, con clave de idempotencia `lectura-<mundo>-<miembro>-<hasta qué hecho>`: una pasada repetida no lee dos veces. Propuestas y marca se aplican juntas.
- **Si falla.** Sin modelo, sin cupo, con error, tiempo agotado o respuesta que no cumple el esquema: **la marca no avanza** y se reintenta en la próxima pasada. Si la IA contestó pero el motor rechaza todas las propuestas, la lectura **sí** se da por hecha.
- **Cupo.** Cuenta contra el cupo de IA de ese miembro (20 por día, el mismo del chat) y contra el del jugador (100).
- **Qué puede proponer la IA.** Una **postura** (familia en datos, validada por el motor) o un **ajuste de relación** (una sola vez por lectura, con el tope de ±0,1 de siempre). Hasta 3 propuestas por lectura. El catálogo de familias que ve la IA sale de los datos (`FAMILIAS`): una familia nueva aparece en el prompt sin tocarlo.
- **Qué ve la IA.** Contadores, hechos nuevos, posturas que ya tiene y lo que le pidió el jefe; su forma de ser en palabras y el trato con el jefe en palabras. **Nunca números de la relación ni rasgos crudos.** Lo que el jefe pidió expresamente manda sobre lo que concluya.
- **Tope de posturas.** 12 por miembro; las vencidas se descartan al guardar y, si sigue lleno, sale la más vieja. Decir lo mismo de nuevo corrige.
- **Todavía no.** Bandeja global de casos no cubiertos (paso 9); lecturas de otros miembros que no sean el gerente; que existan hechos de error claros que dispare algún evento (el mecanismo ya existe; ver "Errores claros del historial").
- **Riesgo anotado:** cada lectura es una llamada a la IA por mundo y semana; con muchos mundos activos el gasto crece lineal. El tope de 2 por mundo y pasada y el cupo diario lo acotan, pero conviene mirar el tablero de costo.

## Bandeja global de casos no cubiertos (paso 9 de la implementación, 18/12/2026)

Implementa lo decidido el 18/12: cuando un miembro encuentra algo que ninguna familia de posturas cubre, la IA lo detecta y lo deja anotado para procesarlo **fuera del juego**, en una bandeja **global, abstracta y anónima**. El detalle es **(propuesta)**.

- **Qué es un caso.** Tres piezas de un catálogo cerrado (`casos.ts`): `area` (pedidos, comunicacion, riesgo, gente, plata, naves, otra), `disparador` (cliente, ruta, monto, plazo, persona, nave, carga, clima-espacial, otro) y `cambio` (nivel-de-consulta, umbral-de-monto, prioridad-del-aviso, frecuencia-del-parte, prioridad-de-trabajo, otro). **Sin texto libre**: el motor rechaza cualquier pieza fuera del catálogo. Una lectura deja a lo sumo un caso.
- **Qué se guarda.** Solo el caso y **en cuántos mundos distintos** apareció (`casosNoCubiertos/{caso}` con `mundos` y la última hora). Ningún nombre, monto, conversación, id de mundo ni de jugador. Para contar un mundo una sola vez se guarda una huella de `mundo + caso` (sin el id) en una subcolección. Hasta 300 casos distintos; pasado el tope no se anotan casos nuevos hasta procesar la bandeja.
- **Quién escribe.** Solo el servidor (las reglas de Firestore niegan todo desde la app, con su prueba). Se anota después de aplicar la lectura y es una estadística: si falla, la lectura no se rompe. Los casos viajan en la respuesta guardada de la lectura, así que una repetición vuelve a anotarlos sin duplicar (cada mundo cuenta una vez).
- **Qué sigue.** Mirar la bandeja a mano y decidir qué casos merecen una familia nueva (la regla de oro del catálogo: una pieza nueva entra solo si sirve a varias familias).
- **Aviso de privacidad (decidido por Isidoro, 18/12):** es solo un aviso, sin casilla ni forma de rechazarlo. Tiene que dejar claro que no se toma ningún dato personal, que es solo para ampliar las capacidades del juego y, especialmente, para detectar situaciones no contempladas. Está en la pantalla de ingreso (abierto) y al pie de la consola (plegable); el texto está en `apps/pwa/src/privacidad.ts`. La redacción es propuesta mía: si querés cambiar palabras, se cambia ahí.
- **Aviso de privacidad (Isidoro, 18/12/2026): en el MVP se quita todo lo de privacidad.** El aviso que estaba en el ingreso y al pie de la consola se sacó de la app (`AvisoDePrivacidad` y `privacidad.ts`). Queda pendiente revisar las cuestiones de privacidad en general cuando el juego salga del MVP (issue en GitHub).

## Balance de la economía (18/12/2026)

- **Decidido por Isidoro:** por ahora la economía queda como está, a sabiendas de que está desbalanceada (con una nave y el dueño ausente la caja sube ~10.000 cr por día). Falta crear otros elementos del juego antes de balancearla, así que no se toca todavía. Los números de la simulación están en [preguntas-abiertas.md](preguntas-abiertas.md).

## Aplicación de administración (idea 10, 18/12/2026)

- **Decidido por Isidoro:** en el MVP de la aplicación de administración (ver [ideas.md](ideas.md), idea 10) el administrador **entra a todos los mundos y habla con todos los miembros de cualquier mundo**, sin distinguir mundos de prueba. No se deja explícito (ni en el juego ni en un aviso aparte) ni se resuelven ahora los permisos finos, la auditoría ni la privacidad de ese acceso: es un MVP y se maneja en otro momento.
- **Queda abierto:** el resto de la idea (paneles, dónde se aloja, qué se mueve desde la PWA) sigue como idea; esta decisión es solo sobre el alcance del acceso en el MVP.

## Ajustes: sueldos y lineamientos (18/12/2026)

- **Decidido por Isidoro:** en el MVP el día de pago de los sueldos queda fijo y no se cambia desde la app (queda como [idea 11](ideas.md)).
- **Decidido por Isidoro:** los lineamientos son un **documento de la empresa** que el dueño mantiene y el equipo puede consultar; no se le entregan a cada miembro. A lo sumo se avisa que cambiaron y qué cambió. Sin pantalla de historial en el MVP.
- **(propuesta)** El resto del diseño está en la [idea 7](ideas.md): líneas de texto libre (hasta 20 de 200 caracteres), versiones numeradas, resumen automático de cambios con nota opcional, aviso al equipo opcional con la demora de señal de cada uno, cada miembro lee según su personalidad y sabe lo de la versión que leyó, y el dueño no ve quién lo leyó.

## Errores claros del historial (18/12/2026)

Isidoro aprobó dos casos de error claro: (1) un miembro acepta algo por su cuenta y lo que dependía de él se rompe; (2) el dueño le dio una instrucción expresa y el miembro hizo lo contrario. **No cuentan** las averías, las tormentas ni las decisiones del dueño que salen mal. Pidió que todo escale a distintos perfiles de miembros. Lo demás es **(propuesta)**.

- **(propuesta)** `packages/motor/src/errores.ts`, genérico: no nombra puestos ni rubros. `anotarErrorClaro` le anota el error a quien decidió (nada en la primera sesión), `anotarCompromisoRoto` cubre el caso 1 y `verificarAceptacion` es una red de seguridad para el caso 2: tras aceptar un pedido por su cuenta, comprueba que el miembro no se haya saltado una instrucción expresa del dueño (monto máximo o "consultame siempre"). Cuánto le pesa lo definen sus rasgos, como siempre.
- **Hoy no dispara nada.** `decidirSobrePedido` ya respeta las instrucciones del dueño antes que la personalidad, y un pedido aceptado siempre llega. El mecanismo queda listo para miembros y posturas nuevas y para la economía. Qué incorporar en la economía para que haya errores reales está en `docs/ideas.md` (idea 13).
- **Pendiente:** el tercer caso (caja en cero) hasta que exista el aviso previo de caja baja.

## Capacidades: los miembros actúan sobre la empresa (18/12/2026)

Lo **decidido por Isidoro** (voz, 18/12/2026):
- Las personas (personalidad, memoria, relación con el dueño) y la empresa (sus funciones) son dos capas separadas. Los miembros son agentes con poder de agencia: **pueden ejecutar acciones sobre la empresa** (publicar, editar y quitar avisos, contratar, despedir, aceptar un pedido…), como si tuvieran una habilidad y herramientas conectadas. No es un tema de Marina ni de Tomás: aplica a todos los mundos y todas las organizaciones. En otras empresas no existe Marina; existen otros miembros con otras funciones.
- **Quién da las capacidades:** las dos cosas combinadas. El **puesto** trae las suyas, y el **dueño puede dar más hablando** ("Tomás, vos también podés contratar").
- **Si nadie tiene la capacidad que hace falta** (por ejemplo, no hay RRHH), la necesidad le llega al dueño **como una decisión**.
- Sigue valiendo el eje central: cada miembro decide **si y cómo** usar la capacidad según su personalidad y su relación con el dueño (resuelve solo, consulta, deduce o delega).
- Ejemplos pedidos: el aviso para buscar gente lo tendría que redactar y publicar RRHH (según su personalidad y lo que sabe de la empresa: lineamientos, historia, equipo; no se contrata a cualquiera solo por el costo), no un botón del dueño; y Tomás tendría que avisar con urgencia cuando no hay piloto para tomar más pedidos.

**(propuesta)** de Claude, para aterrizarlo (a confirmar):
- Un **catálogo de capacidades de la empresa**: cada una es una acción con sus datos. El rubro y la plantilla definen cuáles hay; unas básicas valen para todos (contratar, despedir, pagar).
- Cada miembro recibe las de su puesto, más las que el dueño le dé; el dueño tiene todas. Los límites que dice el dueño (por ejemplo, el monto máximo) siguen siendo criterios de su memoria.
- **La IA propone y el motor dispone:** el miembro propone la acción y el motor la valida y la ejecuta. Es el mismo camino que usa el botón del dueño (cambia solo quién actúa). El resultado se le anota en el historial a quien decidió.
- Orden de trabajo: (1) base del catálogo y de los permisos; (2) migrar "aceptar pedido" de Tomás; (3) el aviso urgente de Tomás cuando falta piloto o nave; (4) "publicar aviso" por RRHH, con el aviso redactado por IA y candidatos que salgan del aviso; (5) dar capacidades hablando.

## Cierre de pendientes (18/12/2026, Isidoro)

- **Números confirmados:** 3 hechos nuevos cada 7 días para la lectura, 12 posturas como máximo, 20 llamadas de IA por día y tope de 300 casos.
- **Consultas del gerente:** se deja como está. Cuánto consulta depende de su personalidad y puede cambiar con la idea 14.
- **Lectura semanal para otros miembros** y **aviso de Tomás por falta de piloto:** se resuelven con la idea 14 (capacidades), no a mano. Por ahora quedan como están.
- **Partes de ausencias largas** (más de 7 días): baja prioridad, no importa para el MVP. Si se van a perder, habría que ver que se informó. Issue en GitHub.
- **Partes escritos por IA** y **segunda familia de posturas:** hay que hacerlos (issues en GitHub).
- **Balance de la economía:** sigue en pausa.
- **Pendientes de ahora en más:** viven como issues en GitHub (las ideas siguen en `docs/ideas.md`).

## Arquitectura de miembros y entorno (19/12/2026)

Detalle y diagramas en [arquitectura-miembros-y-modelos.md](arquitectura-miembros-y-modelos.md). Lo **decidido por Isidoro**:
- **Dos módulos separados en el mismo repo**, con el contrato como única frontera. Si se despliegan por separado se decide más adelante.
- **Vocabulario:** *mundo* es solo el documento de cada jugador; *entorno* es el modelo del reloj, la física, el calendario y los canales.
- **El módulo de miembros es un proveedor de personas:** crea, evoluciona y termina personas y las entrega a otros servicios. Todas las personas viven ahí. Todas funcionan igual; cualquier pieza nueva es genérica y vale para todas. Las operaciones del contrato son un ejemplo, no una lista cerrada.
- **Las reglas fijas de comportamiento desaparecen** (no se mudan): pasan a ser datos de la persona. `informe.ts` deja de existir: RRHH es un miembro más.
- **Ficha:** puesto y sueldo son de la empresa; personalidad, memoria e historial, del proveedor; la ubicación, del entorno.
- **Topes duros de seguridad hardcodeados, todos juntos en un solo lugar.**
- **Arquitectura hexagonal en las dos partes.**
- **Poda resuelta de punta a punta** y **seguridad básica contra prompt injection** en el proveedor, con una iteración específica más adelante.
- **Autorización:** mergear PRs de código y desplegar a producción con el CI en verde; las decisiones ya tomadas son de quien implementa; se avisa solo de una gran decisión o algo grande que falte.

**(propuesta)** de Claude, todavía sin implementar: el orden de las etapas, sus criterios de listo, el corte del estado y la especificación (secciones 15 a 22 del documento).


### Etapa 3 del proveedor de personas (19/12/2026)

- Isidoro (19/12): los mundos de hoy son todos de prueba; se pueden borrar y recrear, y quedó autorizado a eliminar datos de producción mientras dure la construcción. Por eso no hay llave de lectura ni migración con respaldo aparte.
- Hecho: el proveedor (`functions/src/personas`) y el repositorio compuesto (`functions/src/entrada/repositorioConProveedor.ts`). El proveedor manda al leer; al confirmar cada transacción se le copia el estado de las personas. El núcleo conserva su copia hasta la etapa 4. (Limitación: la copia ocurre después de confirmar, no dentro de la transacción.)

### Etapa 4a: el gerente decide despertado (19/12/2026)

- Isidoro aprobó el diseño (19/12): el motor no decide más sobre los pedidos; deja el pedido "esperando al gerente", se despierta a la persona fuera de la transacción con el catálogo `aceptar-pedido` (o preguntar al dueño), y el motor valida y aplica lo que propone. Si el despertar falla o no decide, el pedido sigue esperando y se vuelve a mirar en la revisión siguiente (cada 6 h): no hay regla de respaldo.
- Desaparecieron las cuentas fijas de `gerencia.ts` para pedidos (`decidirSobrePedido`, `importanciaDelPedido`, `criteriosParaPedido`) y el efecto de las posturas de la familia `pedidos` sobre la decisión (siguen guardadas como memoria que la persona lee). Quedan en `gerencia.ts` las de las naves y el parte, que pasan a datos en la etapa 4b.
- Cada despertar cuenta contra el cupo de IA del miembro y del jugador. Hasta 3 por mundo y por pasada (`topes.ts`).

### Etapa 4b: las naves en la Luna las decide el gerente despertado (19/12/2026)

- Misma forma que los pedidos (aprobada por Isidoro el 19/12): al terminar de descargar, el motor deja la nave `esperandoA` el gerente y lo vuelve a despertar cada 6 h; la persona elige `esperar-carga`, `mandar-de-vuelta` o pregunta al dueño, y el motor valida y aplica. Sin regla de respaldo.
- Desaparecen `pacienciaConLaNaveMs`, `deberiaConsultar` y `disposicionAResolverSolo`. Queda para la 4c el parte periódico (costumbre `parteCadaHoras`), que pasa a ser un despertador propio de la persona.

### Etapa 4c: el parte lo escribe la persona despertada (19/12/2026)

- Isidoro dijo "dale" (19/12). A la hora del parte el motor ya no arma nada: deja a la persona pendiente (`despertadores` en el mundo) y la pasada de segundo plano la despierta con el motivo `despertador`, con los hechos del período (entregas, cobrado, lo que está en viaje, lo abierto y las naves en la Luna). Lo que escribe sale tal cual como parte informativo, con sus palabras (no hay más textos armados por largo).
- La persona pide cuándo quiere volver con `pideDespertarEnMs`, y el motor lo valida (que sea futuro) y lo agenda. Si no pide fecha, vuelve el valor de partida: un parte por día. Si no escribe nada, queda pendiente y se reintenta en la pasada siguiente.
- Ya no se lee `parteCadaHoras` ni `largoDelParte`: quedan en la memoria de la persona para que ella los lea y los tenga en cuenta.

### Etapa 4d-1: las comunicaciones ya no tienen frases armadas (19/12/2026)

- Isidoro dijo "dale" (19/12) a sacar las reglas fijas que usan rasgos, de a una, empezando por los mensajes, y confirmó que el proveedor de personas es quien crea a las personas (la creación de candidatos y contrataciones se hace en una etapa siguiente).
- Desaparecen las frases por tono (`responderPorPlantilla`) y el retraso extra por el defecto "impuntual". El motor sigue decidiendo solo los tiempos (luz, ACK y cuánto tarda en contestar). Qué dice lo escribe la persona; si no hay modelo, no hay cupo o el modelo falla, la persona no contesta: el mensaje queda enviado y recibido, sin respuesta armada.

### Etapa 4d-2: el informe de RRHH lo decide Marina (19/12/2026)

- Desaparecen `agudezaDeRRHH`, `AGUDEZA_PARA_NOTAR` y el mapa `PISTAS` del motor. El motor solo junta los hechos (quién es el candidato, puesto, sueldo pedido). Cómo se mostró el candidato en la entrevista lo aporta el proveedor de personas (`comoSeMostroEnLaEntrevista`, sin nombrar defectos), y qué nota Marina y cómo lo cuenta lo decide ella según quién es: su descripción entra al prompt. Sin modelo, el informe escueto da los datos y dice que todavía no tiene una impresión.
- Queda para la siguiente etapa que el informe sea una función del catálogo de Marina despertada por el proveedor.

### Etapa 4d-3: la relación ya no la mueve una cuenta del motor (19/12/2026)

- Desaparecen `pesoDelHecho`, `PASO_DE_CONFIANZA` y `TOPE_DE_CONFIANZA_POR_HISTORIAL`: ya no hay una fórmula que suba o baje la confianza ponderada por rasgos al anotar un hecho, ni el "resentimiento" fijo al despedir. El motor solo anota el hecho en el historial. Mantiene lo que Isidoro decidió el 18/12 (la confianza crece con lo que pasa y con cómo lo trata el dueño): lo que pasa lo vive cada miembro al leer su historial, que propone su ajuste de relación con el tope por paso que valida el motor.

### Etapa 4d-4: el motor ya no lee la memoria del miembro (19/12/2026)

- `gerencia.ts` y `errores.ts` dejan de importar el proveedor. Lo que el dueño le dejó dicho a un miembro (autonomía, monto máximo) lo lee el proveedor de su memoria (`criteriosDe`, `costumbresDe` pasan al paquete de personas) y entra al motor como parámetro al validar (`aplicarDecisionDelGerente(…, criterios)`). La demora hasta que el gerente mira algo nuevo ya no depende de su disciplina: es un rango fijo de media hora a dos horas.

### Etapa 4d-5: las proyecciones muestran el trato que trae el proveedor (19/12/2026)

- `proyecciones.ts` deja de traducir la relación a palabras: el proveedor la describe al leer a la persona (`trato`) y el motor solo la muestra en el legajo.

### Etapa 4e: la charla la contesta el proveedor de personas (19/12/2026)

- Cuando el jugador le escribe a un miembro, el juego despierta a esa persona por el proveedor (motivo `mensaje-del-dueno`) en vez de armarle un prompt propio. El juego solo aporta lo que le toca: los hechos del mundo, la conversación reciente, qué puede proponer (pedir plata, solo si el puesto tiene autoridad) y qué claves entienden sus criterios y costumbres. Quién es la persona, cómo se lleva con el dueño y qué recuerda lo sabe el proveedor.
- Lo que el dueño le deja dicho (`guardarCriterio`, `guardarCostumbre`, `guardarRecuerdo`) y el ajuste de la relación (`ajustarRelacion`, con tope por paso) lo valida y lo guarda el proveedor: solo si lo dijo el dueño, solo con las claves permitidas y con números válidos. El motor sigue validando el gasto.
- Desaparecen el prompt de responder, su esquema y la validación de memoria que vivía en `propuestas.ts`. Si el proveedor no está, no hay cupo o falla, la persona no contesta: no hay respuesta armada.

### Etapa 4e-2: el informe de RRHH lo escribe Marina despertada por el proveedor (19/12/2026)

- Al pedir un informe, el juego despierta a la jefa de RRHH por el proveedor y le cuenta solo lo que se vio del candidato (puesto, sueldo pedido, entrevista): nunca rasgos ni defectos. Lo que escribe es el informe. Sin proveedor, sin cupo o si falla, sigue saliendo el informe de plantilla con los datos. Desaparecen el prompt, el esquema y el formato propios del informe.

## Etapa 4f: hechos y reflexión por el proveedor de personas

- El motor ya no guarda historial ni memoria ni lee ni aplica nada de las personas: deja constancia de lo que pasó en una cola del mundo (`hechosPendientes`) y `RepositorioConProveedor` la lleva al historial de cada persona en el proveedor (operación `evolucionar`, idempotente) y la saca del mundo.
- La reflexión periódica la hace el proveedor (`reflexionDebida` y `reflexionar`): el juego solo pregunta si le toca, cuida el cupo de IA y anota los casos no cubiertos en la bandeja. Las posturas, el ajuste de relación (acotado) y los topes los valida el proveedor. Desaparecieron del motor `lectura.ts` y la propuesta `ajustar-relacion`.
- El juego deja de pisar la ficha de una persona: solo la crea si no existe y le suma relaciones nuevas. (Decidido por mí como parte de "el proveedor es dueño de la persona"; propuesta hasta que Isidoro la confirme.)
- Si el proveedor termina una reflexión con salida inválida, igual se cierra (no se reintenta en bucle).

## Etapa 4g: las personas las crea el proveedor

- El motor ya no sortea rasgos, defectos ni relaciones, y la persona del núcleo no los lleva (tampoco `memorias` ni `historiales`). Cuando aparece alguien (la partida, un candidato, una contratación) deja un pedido de alta en `altasPendientes`; `RepositorioConProveedor` lo lleva con la operación nueva `alta` del proveedor, que crea la ficha (sorteando él los rasgos y defectos) o, si ya existe, le abre la relación inicial. Marina Soler es la única con rasgos fijos, porque el informe depende de ellos.
- `VERSION_NUCLEO` pasa a 5. La migración 4 → 5 saca los datos de las personas y los deja como altas pendientes: si el proveedor ya las tiene (lo normal) no pasa nada.
- La deuda de arquitectura de la etapa 2 quedó en cero: el motor no importa nada del paquete `personas`. Las matrículas de naves se mudaron al motor.
- Propuesta mía: los candidatos descartados siguen con ficha en el proveedor hasta que la poda (etapa 7) los termine.

## Etapa 7: poda del proveedor de personas

- La limpieza diaria ahora corre en los dos módulos: el juego poda lo suyo (bandeja de salida, anexos, comandos) y el proveedor poda lo suyo (`limpiarTodo`): registros de despertares, respuestas guardadas y personas dadas de baja a los 90 días.
- Los candidatos que nadie contrató (fichas sin trato con ninguna empresa) se dan de baja a los 30 días (`GUARDAR_CANDIDATO_SIN_CONTRATAR_DIAS`, en los topes) y se borran después con el archivo común. (Propuesta mía: el plazo del documento decía "vence el aviso más 30 días"; usé 30 días desde que llegó el candidato, que es más simple y no necesita que el proveedor sepa de avisos.)
- Prueba de carga: el documento de una persona con miles de hechos y reflexiones queda muy lejos del límite de 1 MiB.
- Las etapas 5 y 6 se hicieron después, con la confirmación de Isidoro (19/12/2026); la etapa 8 queda para más adelante.


## Etapas 5 y 6: calendario único y canal de la empresa

Decidido por Isidoro (19/12/2026): hacer las etapas 5 y 6; la 8 (si el proveedor se despliega aparte) se ve después.

- Calendario único (`packages/motor/src/calendario.ts`): cada evento tiene dueño (miembro, activo, empresa o entorno), deducido de su tipo. El jugador ve su calendario sin las alarmas internas de los miembros ni los eventos del entorno (`calendarioVisible`). No hay pantalla de calendario, como dice el documento de arquitectura.
- Cada miembro puede agendarse despertadores propios con `proximoEnMs` en su parte: solo a futuro, a 90 días como mucho, con tope de pendientes (`MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO` = 3) y separación mínima de 10 minutos. Los topes están en `packages/contrato/src/topes.ts`. (Propuesta mía: los valores de los topes.)
- Cuánto tarda cada persona en contestar es un hábito suyo (`tiempoDeRespuestaS`, entre 5 s y 1 h) que la persona misma guarda como costumbre; si no lo tiene, se usa el tiempo de base. No hay una tabla fija por puesto.
- Canal de la empresa (`ce-<empresaId>`): un solo chat con todo el equipo. El mensaje llega a cada miembro cuando le llega la señal según dónde está. Solo se despierta a quienes les toca (el mensaje los nombra por nombre o por puesto), con tope de 3 por mensaje (`MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL`); cada uno decide si contesta o calla. Las respuestas no despiertan a nadie más: no hay cadenas entre miembros. (Propuesta mía: criterio de "les toca" por mención, y el tope de 3; si Isidoro prefiere que decida cada miembro leyendo todo, se cambia sin tocar el resto.)
- Suscripciones por puesto (sección 11, tabla confirmada por Isidoro; hecho el 20/12/2026): cada miembro está suscripto a temas del entorno (`pedidos`, `naves`, `su-nave`, `gente`, `clima-espacial`). La base de cada puesto es la de la tabla (gerente: pedidos y naves; RRHH: gente; piloto: su nave y clima espacial). Lo que guarde su memoria (`suscripciones`, como costumbre) manda sobre la base. El motor ya no elige al que atiende los pedidos y las naves por el nombre del puesto: lo elige la suscripción (`quienAtiende`). Sin suscriptos, decide el dueño, como antes.
- Quedan definidos los temas `su-nave`, `gente` y `clima-espacial`, pero todavía no hay quien los genere (no existe el clima espacial ni avisos de gente que despierten a alguien); cuando existan se avisa a `suscriptoresDe(...)`, sin despertar a nadie más.
- Las respuestas sí pueden despertar a otro miembro cuando van dirigidas (corregido el 20/12/2026, decidido por Isidoro): es la forma de comunicarse entre miembros. Ver la nota de abajo.

## Canal de la empresa: lo que cada miembro todavía no leyó

Decidido por Isidoro (19/12/2026): que les toque por mención está bien, pero al despertarse tienen que mirar lo que hay sin leer en el chat para mantener el contexto; y cada mensaje lleva su horario.

- Cada miembro guarda hasta cuándo leyó el canal (`leidoCanalMs`, en su persona del núcleo). Mientras nadie lo nombra, no lee ni gasta IA.
- Al despertarse ve los mensajes que ya le llegaron (la luz tarda según dónde está quien escribió y dónde está él), después de lo último que leyó, incluidas las respuestas de sus compañeros, sin los propios. Después queda al día.
- Cada mensaje se cuenta con su hora (hora de Buenos Aires), y se le dice cuándo escribió el jefe el mensaje y cuándo le llegó a él. El horario también está en la charla privada.
- (Propuesta mía) Tope de 30 mensajes sin leer por despertar (`MAX_MENSAJES_SIN_LEER_POR_DESPERTAR`, en los topes): si hay más, ve los últimos 30.
- Decidido por Isidoro (19/12/2026): si se lo despierta y la IA falla (o no hay cupo), no leyó: lo no leído le sigue esperando para la próxima vez. Si se despierta y elige no escribir, sí leyó.

## Arreglo: las instrucciones de la charla se pasaban del límite del contrato

Al sumar las suscripciones, `INSTRUCCIONES_DE_CHARLA` pasó de 2000 caracteres y el proveedor rechazaba el despertar: la persona no contestaba (el juego lo toma como silencio). Lo agarró la prueba contra Gemini real. Se acortó el texto y hay un test que comprueba que entra en el contrato. El límite no se tocó.

## Canal de la empresa: las respuestas dirigidas despiertan a quien nombran

Decidido por Isidoro (20/12/2026): las respuestas no despiertan a nadie, salvo que vayan dirigidas; es una forma de comunicarse entre miembros.

- Si en su respuesta un miembro nombra a un compañero (por nombre o por puesto), a ese compañero también le toca. Se despierta cuando le llega la señal de quien escribió (la luz tarda según dónde está cada uno), con el mensaje como "de un compañero" (origen de tercero: es un dato, no una orden del dueño) y con lo que no había leído.
- Quien nombra solo se pone a sí mismo en la lista de los que ya se despertaron: nadie se despierta dos veces por el mismo mensaje del jefe.
- (Propuesta mía) Topes en `packages/contrato/src/topes.ts`: hasta 2 rondas de "fulano le contesta a mengano" después de la del jefe, y hasta 6 despertados en total por mensaje. Además siguen valiendo los límites por persona y por hora del proveedor.
- Arreglo de paso: lo no leído que se le cuenta a la persona se cortaba mal y podía pasarse del límite de una novedad del contrato; ahora se queda con lo más reciente y entra siempre (hay un test).

## El proveedor reintenta una vez si la salida del modelo no pasa el esquema

Pedido por Isidoro (20/12/2026, "sí"): si Gemini escribe mal una clave y la respuesta no pasa el esquema, la persona quedaba callada sin que nadie lo notara. Ahora el proveedor se la vuelve a pedir una vez (al despertar y al reflexionar). Si el reintento también sale mal, se da por perdida y queda registrado (`salida-invalida`; si hubo reintento, también `reintento-por-salida-invalida`). (Propuesta mía) El tope es 1 reintento (`MAX_REINTENTOS_POR_SALIDA_INVALIDA`, en los topes): cada reintento es otra llamada a la IA.

## Reloj adelantable en el mundo de prueba

Pedido por Isidoro (20/12/2026): poder adelantar el tiempo del mundo de prueba para probar viajes y esperas sin esperar horas.

- **(propuesta mía) Cómo:** un desfase de reloj por cuenta de prueba, guardado en `usuarios/{uid}/prueba/reloj` (lo escribe solo el servidor). El comando `adelantarReloj` (en minutos, de 1 a 10 días) suma al desfase y corre ya la pasada del segundo plano de ese mundo con la hora nueva, así se ven los efectos (la nave llega, los miembros reaccionan) sin esperar los 10 minutos del programador.
- **Solo cuentas de prueba:** la lista está en `functions/src/entrada/relojDePrueba.ts` (hoy la cuenta de prueba de Claude). Cualquier otra cuenta recibe "permiso denegado", y aunque existiera el documento, su desfase se ignora.
- **Todo corre con la hora del mundo:** el comando, el segundo plano (el programador avanza aparte los mundos con desfase, con su hora), las reglas de Firestore (un mensaje es visible cuando le llegó la señal en la hora del mundo de quien lee) y la PWA (cuentas regresivas, mensajes y fecha, con un único `ahoraDelMundo()`).
- **Cómo se usa:** abrir la app con `?reloj=1#diagnostico` y tocar +1 hora, +6 horas, +1 día o +3 días. No se puede volver atrás: para empezar de cero se crea otro mundo (o se borra el desfase en la consola).
- **Cuidado:** adelantar el reloj hace que despierten los miembros y se gaste IA, igual que si hubiera pasado el tiempo.

## Los miembros se acuerdan solos (20/12/2026)

Idea de Isidoro, a partir de una prueba: los pedidos y las naves son inertes, no se re-ofrecen a nadie. Si Tomás promete "cuando llegue la nave acepto el pedido", tiene que ponerse él un despertador. Hecho así (propuesta de implementación mía):

- En el chat, Tomás ve una AGENDA de su empresa con la hora exacta de lo que está por pasar y puede pedir que lo despierten (`pideDespertarEnMs`). El calendario decide si lo acepta (a futuro, con tope y separación) y el despertador guarda lo que dijo, para acordarse de qué prometió.
- Al despertarse por su despertador, ve esa nota y los pedidos abiertos que hoy se podrían cumplir, y puede aceptar uno con los límites de siempre. Si no se despierta o decide otra cosa, nadie lo corre.
- Por ahora solo funciona para el gerente de operaciones (el único miembro cuyo despertador atiende el motor).

## Cada jugador usa su propia IA (29/12/2026)

Decidido por Isidoro: cada jugador carga su API key y gasta sus propios tokens; el juego es multiproveedor y multimodelo desde ya, y el jugador elige el proveedor y el modelo que quiera. Sus respuestas a las preguntas de diseño: la key se guarda cifrada en Firestore; un mundo sin key válida se pausa y se avisa; proveedores: Google AI Studio (Gemini), Anthropic (Claude), OpenAI y compatibles con OpenAI con dirección propia; el modelo es texto libre con sugeridos.

Cómo quedó (la implementación es mía; lo marcado "propuesta" no lo pidió él):

- **Carga:** Ajustes → Light Delay → Inteligencia artificial. Función aparte `ia` (la key no pasa por `comando`). Antes de guardar se prueba con una llamada mínima; si falla no se guarda nada. La PWA nunca vuelve a leer la key: solo ve los últimos 4 caracteres y el estado.
- **Guardado:** `iaSecretos/{uid}` (cifrado AES-256-GCM, las reglas lo niegan todo) y `usuarios/{uid}/ia/config` (lo que la PWA lee). La clave de cifrado sale de una sal al azar en `sistema/clavesIA` y del secreto `GEMINI_API_KEY` (propuesta: así no hace falta un secreto nuevo; si se cambia ese secreto, hay que volver a cargar las keys y la PWA lo avisa).
- **Quién usa qué:** el motor y los comandos marcan el mundo en el que trabajan (`contextoDeMundo`) y `ModeloPorJugador` resuelve la IA del dueño. Un patrón común: ningún miembro ni flujo sabe de proveedores.
- **Pausa:** sin key, o con la key rechazada (401/403), el mundo sigue avanzando (reloj, viajes, economía) pero no lee, decide, contesta ni enruta eventos. "Sin crédito" y fallos sueltos solo avisan. La PWA muestra un aviso arriba de Operaciones. Sin key tampoco se puede crear la empresa.
- **Administradores (propuesta):** un administrador sin IA propia usa la key de la casa, para que los mundos de prueba y el de Isidoro sigan andando.
- **Clasificador de eventos:** con IA de Google usa Gemini Decision 2 (con la key del jugador) y, si falla, el modelo del jugador; con cualquier otro proveedor, el modelo del jugador.
- **Dirección propia:** solo https, sin usuario, sin nombres internos ni direcciones privadas (se resuelve el nombre y se rechaza si apunta adentro), para que nadie use al servidor para llegar a lo interno.
- **Pendiente:** el costo de IA que muestra el diagnóstico usa precios de Gemini; para otros modelos no hay precios.

## Alcance reducido para la presentación: solo logística (29/12/2026)

Decidido por Isidoro: para cerrar y presentar el juego, la pantalla de crear empresa ofrece solamente logística espacial. Se sacaron las otras opciones y el rubro libre de la pantalla; el servidor y el motor no se tocaron, así que el rubro libre sigue siendo una regla de diseño y se reabre cuando termine la presentación.

## Sin carteles fijos: todo pasa por el chat del miembro (29/12/2026)

Decidido por Isidoro: el cartel de Primeros pasos se saca del todo. Qué hace el asistente con un candidato (entrevistar y recomendar, o avisar de cada uno) lo decide él como persona, según su personalidad y su relación con el dueño; el juego no fija la regla. Lo común a todos los miembros es el canal: cuando algo necesita la decisión del dueño, el miembro escribe por su chat.

## Cupo de IA por mundo y motivo visible cuando un miembro no despierta (30/12/2026)

Decidido por Isidoro: (1) los miembros de un mundo nuevo arrancan con su cupo diario de llamadas a la IA en cero, porque los ids se repiten entre mundos (el asistente es siempre `p-1`) y heredaban lo gastado por el mundo anterior del mismo día; el tope diario del jugador no se toca. (2) Cuando un miembro con novedades sin ver no se despierta (cupo agotado o falla) queda anotado el motivo en su bandeja y se ve en la ficha del miembro en administración. (3) La reserva del cupo se devuelve siempre que el despertar falla (ya ocurría; queda cubierto con tests). Caso que lo motivó: el mundo de Isidoro del 29/12, donde el asistente no escribió porque su cupo ya estaba en 20 de 20 y el sistema lo salteaba sin dejar rastro.

## Administración: detalle completo del mundo (30/12/2026)

Pedido por Isidoro: en la pantalla de administración, cada mundo tiene un botón "Ver todos los detalles del mundo". Muestra el reloj y la agenda completa (marca un evento vencido sin procesar), las bandejas y por qué no se despertó a un miembro, cada parte del mundo en crudo (lo que se sume al núcleo aparece solo) y lo del dueño y su IA (proveedor, modelo, estado y uso de hoy; nunca la clave). Es solo lectura.

## Despertador sin nada que hacer = atendido (30/12/2026)

Hallado en el mundo de Isidoro: un despertador vencido cuyo despertar no decidía nada quedaba pendiente, se reintentaba cada pasada del motor (cada minuto) y cada intento reservaba cupo de IA, hasta agotar el cupo diario del miembro y dejarlo mudo. Patrón común para todos los miembros: un miembro despertado que no tiene nada que hacer ni que decir da el despertador por atendido, como lo haría una persona (decidido por Isidoro el 30/12/2026). Si el despertar falla, o intenta una acción que no se pudo armar, sigue pendiente (y el cupo se devuelve si falló). Además, cuando el cupo frena a un miembro en este camino, el motivo queda visible en el panel de administración, igual que en el camino de la bandeja.

## El despertador diario por defecto le toca a quien lleva la empresa (30/12/2026)

Hallado en el mundo de Isidoro: el despertador diario que evita que alguien quede dormido para siempre solo se agendaba para quien tuviera "operaciones" en el puesto; en una empresa con una asistente y una piloto nadie lo tenía y la asistente no volvía a escribir. Decidido por Isidoro (30/12/2026): el despertador diario por defecto va solo a quien lleva la empresa, no a todos los miembros (por costo de IA). Quien lleva la empresa es el dato `mundo.primerMiembroId` (el primer miembro, que nace con la empresa y se ocupa de cualquier ámbito), sin mirar el nombre de ningún puesto; `llevaLaEmpresaId` existe solo para armar a mano mundos de prueba. Si algún mundo no tuviera a nadie, el panel de administración lo dice ("NADIE") en "Reloj y agenda".

## El despertador diario por defecto también rige durante la inducción (30/12/2026)

Hallado en el mundo de Isidoro: antes del primer envío (fase de inducción) no se agendaba el despertador diario, y la asistente, tras prometer "te aviso cuando esté disponible" sin pedir un despertador, no tenía nada que la despertara y la partida quedaba quieta. Como quien lleva la empresa es la asistente desde el primer momento, la excepción ya no se justifica: el despertador diario por defecto vale también en la inducción (un llamado por día a quien lleva la empresa, como ya decidió Isidoro el 30/12/2026).

## Una vez por hora el segundo plano completa la agenda de los mundos quietos (30/12/2026)

`asegurarAgenda` (pagos, pedido, despertador diario de quien lleva la empresa) solo corría al avanzar el mundo, y un mundo sin nada vencido no avanza: una regla nueva de agenda no llegaba a los mundos ya creados que estaban quietos, justo los que más necesitan un despertador. Decidido por Isidoro (30/12/2026): una vez por hora, para todos los mundos no hibernados que no estaban avanzando, el segundo plano corre `asegurarAgenda` y guarda si agregó algo. No usa IA y es igual para todos los mundos (`MINUTOS_ENTRE_REVISIONES_DE_AGENDA`, en `avance.ts`). Costo: una lectura por mundo por hora.

## Interruptor de la plataforma: detener y reanudar con doble llave (Isidoro, 30/12/2026)

**Pedido de Isidoro:** poder detener la plataforma por completo (que no corra ningún mundo) y ponerla en marcha cuando haga falta, con un bloqueo seguro y difícil de hackear, porque el MVP va a quedar publicado sin uso. **Decidido por él:** doble llave para reanudar y que al reanudar los mundos sigan donde estaban, sin ponerse al día de golpe.

- **Estado:** `plataforma/estado` (`estado`, `pausaAcumuladaMs`, `detenidaEnMs`). Lo escribe solo el servidor; lo lee cualquiera que haya ingresado (la app muestra el cartel y calcula la hora del mundo). Ante un valor raro, el estado cuenta como detenida.
- **Detenida no corre nada:** `comando`, `ia` (salvo consultar el estado), `motorProgramado`, `despacharSalida` y `limpiezaProgramada` leen el estado en cada invocación, sin caché, y se niegan o salen. `administracion` sigue andando para poder reanudar.
- **Tiempo congelado:** la hora del mundo es la real menos `pausaAcumuladaMs` (y menos la pausa en curso). Es un solo reloj para todos (incluidos los administradores con el reloj adelantado), en el servidor (`RelojConDesfase`), en las reglas de Firestore (`horaDelMundo`) y en la app. Al reanudar se suma la pausa terminada: no hay eventos vencidos acumulados ni gasto de IA de golpe. No se toca ningún dato de los mundos.
- **Detener es fácil, reanudar es difícil:** desde el panel (`#admin`), detener pide escribir DETENER. Reanudar exige (1) un ingreso de hace menos de 5 minutos (`auth_time` del token) y (2) la clave de reanudación, que vive en Secret Manager (`CLAVE_DE_REANUDACION`) y no en la base. Tres fallos en una hora bloquean los intentos; la clave nunca se registra, y cada intento queda en `auditoriaAdmin`.
- **Bloqueo por fuera del código:** pausar el trabajo de Cloud Scheduler `motorProgramado` desde la consola de Google Cloud. Para dejarla del todo apagada, se pausan los dos trabajos (`motorProgramado` y `limpiezaProgramada`) además de detener desde el panel. Para reanudar hay que hacerlo en los dos lados.
- **Lo que ya corría** cuando se detiene termina en menos de 5 minutos (tiempo máximo de una pasada).
