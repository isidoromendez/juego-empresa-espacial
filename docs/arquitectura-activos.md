# Arquitectura de activos, organizaciones y economía (diseño integral)

> **Estado: charla por voz con Isidoro del 26/12/2026. Nada de esto está implementado.** Desarrolla la [idea 16](ideas.md#16-fases-del-vuelo-con-física-real-combustible-ventana-quemados-y-crucero) y continúa el planteo de "Modelos de Activos" de [arquitectura-miembros-y-modelos.md](arquitectura-miembros-y-modelos.md). Se construye todo junto, en capas, con un solo push y un solo despliegue al final, porque no hay jugadores reales: **sin migraciones, sin compatibilidad y sin código transitorio**; los mundos creados se borran.
>
> **Cómo se marca cada cosa:** **Decidido por Isidoro** = lo dijo él o lo aceptó expresamente. **(propuesta)** = lo propuso Claude y todavía no lo confirmó. Nada pasa a [decisiones.md](decisiones.md) hasta que él lo cierre.
>
> **Eje central:** los miembros deciden como personas (puesto, personalidad, relación con el dueño, cultura de la organización). Donde este documento dice "decide el miembro", la respuesta es "depende del miembro y de la cultura", no una regla.

## 0. Principios de diseño (meta decisiones)

Salen de lo que Isidoro decidió y corrigió en la charla del 26/12/2026 y de las reglas firmes del repo. Sirven para decidir sin preguntar cada vez: ante una duda de diseño, se aplican en este orden de preferencia, y si ninguno resuelve, se le pregunta.

**Cómo decide el mundo**

1. **Personas, no reglas.** Los miembros deciden como personas (puesto, personalidad, relación con el dueño, cultura de la organización). Ante "¿qué hace el juego cuando…?" la respuesta es "depende del miembro, la cultura y lo que diga el dueño". No se inventan reglas fijas, permisos por puesto ni penalidades en el código; las consecuencias las deciden las personas.
2. **La IA propone, el motor dispone.** El motor es puro y determinístico: calculadora y ejecutor, no asesor. No arma menús de opciones: responde preguntas y valida y cumple lo físicamente posible. Sin reloj, azar ni Firebase globales; todo entra por parámetros.
3. **Cada proveedor es dueño de lo que posee y calcula sus propios hechos.** Personas, activos y organizaciones tienen su paquete, su contrato y su colección. El banco calcula la deuda, el proveedor de activos el estado de la nave, el motor el tiempo, la física, la agenda y las transferencias. Solo `entrada` conecta los módulos. Se extrae el esqueleto común cuando existen los tres, no antes.
4. **Datos para decidir.** A quien decide se le muestran los hechos relevantes; la decisión es suya.

**Cómo es el mundo**

5. **Causa antes que azar.** Toda necesidad y todo precio tienen una causa física o económica que se puede aprender y anticipar. El azar existe solo para imprevistos del entorno, con semilla determinística y forzables por el administrador.
6. **Todo se conserva.** La plata y el combustible tienen dos puntas en cada movimiento. Se crean una sola vez (reparto inicial, reservas naturales finitas) y los tests cuidan el invariante.
7. **Ciencia dura, una sola física.** Un modelo de vuelo único; las capacidades dicen qué puede hacer cada activo; las organizaciones simuladas usan la misma física que el jugador, sin atajos. Los precios emergen de los costos reales.
8. **Rubro libre, datos en vez de código.** Nada del núcleo es exclusivo de la logística. Capacidades, herramientas (activos), plantillas de cultura y series se agregan cargando datos.
9. **Un concepto general antes que piezas sueltas.** Si dos cosas son del mismo tipo (préstamo y transporte son acuerdos; calculadora y nave son activos; empresa y gobierno son organizaciones), un solo modelo.
10. **Transparencia.** Los impuestos se ven como línea aparte; los estados (deuda, atraso, stock) los calcula quien los posee y los lee todo el que los necesita.
11. **Sandbox sin final.** La presión viene de la deuda, los costos y el mercado, no de objetivos escritos. Los valores de partida se recalibran jugando, con un tablero para verlos y perillas para ajustarlos, nunca con reglas automáticas.

**Cómo se trabaja**

12. **Diseño integral antes que código.** Una pregunta por vez, con recomendación, razón y costo; el usuario decide. No se implementa nada sin que lo pida.
13. **Decidido vs propuesta.** Lo que dijo o aceptó Isidoro se marca como decidido; lo demás es "(propuesta)" hasta que lo confirme.
14. **Sin migraciones ni código transitorio** mientras no haya jugadores reales: se construye el diseño final directo, en capas, con commits locales y tests en verde, y un solo push, merge y despliegue al final.
15. **Cuidar costos.** Probar todo en local antes de empujar; correr `probar-prompts` solo si cambia un prompt o su esquema; los despertares son determinísticos y los miembros duermen hasta que los necesitan, así que la IA solo cuesta cuando hay una conversación real.
16. **Pruebas completas en el navegador** después de cada construcción grande, jugando como dueño y forzando imprevistos.
17. **Reglas firmes del juego:** rubro libre, ciencia dura, sandbox sin final, tiempo real, PWA mobile-first, agentes con iniciativa y demora de señal según la posición de cada uno.

**Errores que corrigió Isidoro (no repetir)**

- Proponer una regla fija donde la respuesta es "depende del miembro" (quién habla con el banco, quién decide la carga).
- Dejar que el motor calcule hechos que pertenecen a otro dueño (la deuda y los días de atraso son del banco).
- Generar demanda por sorteo del mundo: vuelve el mercado impredecible; las necesidades tienen causa.
- Un atajo para un caso que el rubro libre vuelve real (superficie-órbita): se hace el modelo general.
- Que el motor arme opciones en vez de que la persona use una herramienta.
- Implementar sin que se lo pidan.

## 1. Decidido por Isidoro (26/12/2026)

### 1.1 Activos, naves y combustible

- **Combustible por nave.** Es un recurso de cada nave, no de la empresa, y vive en la nave (en el proveedor de activos).
- **Cuánto combustible carga lo decide el piloto**: el necesario y no de más, porque más combustible es más masa que mover.
- **El combustible no aparece solo.** Se carga en una **estación de carga**. Hay una orbital en la Tierra y otra en la Luna; la terrestre es más barata, porque el combustible lunar hubo que llevarlo. La estación es un **activo** con su propio tanque, puede pertenecer a otra organización y es el único tipo de activo que saca combustible del mundo.
- **El combustible es un bien físico con productores.** Hay organizaciones simuladas que lo producen (refinerías, minas de hielo), cada una con una **reserva natural finita, muy grande**, y un **ritmo máximo de producción**. Las estaciones les compran a ellos y los equipos les compran a las estaciones. El precio sube cuando baja el stock, sin que nadie lo fije a mano. A la naturaleza no se le paga.
- **Las naves nunca tocan suelo.** Se construyen y operan en órbita. La carga sube y baja de la superficie en otros vehículos.
- **Modelo de vuelo único.** Un trayecto va de un estado a otro y cada punta puede ser una **órbita o la superficie** de un cuerpo; lo que cambia es el presupuesto de delta V. Qué puede hacer cada vehículo lo dicen sus **capacidades**: una nave orbital no tiene la de aterrizar, una lanzadora sí. Los vehículos de las organizaciones simuladas usan **la misma física**, así que sus precios y demoras salen de lo que cuesta de verdad el trayecto. Como el rubro es libre, una empresa puede dedicarse a subir y bajar carga.
- **Una nave puede llevar varios pedidos de varios clientes en un mismo vuelo.**
- **Salir desalineado de la órbita gasta más combustible** (más delta V).
- **Las naves no son fijas.** Cada **astillero** simulado tiene **series**: conjuntos de naves con las mismas especificaciones físicas (masa en seco, empuje y rendimiento del motor, tanque, bodega) generadas por el proveedor de activos a partir de parámetros físicos, sin catálogo escrito a mano. Dentro de una serie las naves nacen iguales y se diferencian con el uso (desgaste, defectos latentes, historial de reparaciones). Entre astilleros hay series distintas. **El catálogo es el del arranque** (26/12/2026); agregar una serie nueva más adelante es solo cargar datos.
- **Proveedor de activos**, como el de personas: genera activos para las organizaciones (naves, vehículos de carga, estaciones, talleres, y en otro rubro una excavadora).
- **La herramienta es un activo desde el diseño.** Una herramienta es un cálculo puro con nombre, entradas y salidas que un miembro invoca como función; el módulo de cada dominio registra las suyas y cada organización ofrece a sus miembros solo las que tiene. Por ahora todas las empresas reciben las básicas de su rubro; comprar o mejorar herramientas queda para después.
- **El motor es calculadora y ejecutor, no asesor.** No arma menús de opciones. El miembro propone cuándo salir; puede preguntarle al motor cuánto costaría salir en un momento dado (delta V, combustible, llegada, si alcanza) o cuál es el momento más barato en un rango, y cuando ordena la salida el motor valida que sea físicamente posible y la ejecuta.

### 1.2 Organizaciones, cultura y directorio

- **Proveedor de organizaciones.** Una organización es **privada** (una empresa) o **gobierno**. Hoy no hay más tipos.
- **La cultura se va moldeando** con lo que dice el dueño y con los usos y costumbres de los miembros. Es conocimiento compartido, en lenguaje natural, que entra al contexto de todos los miembros. El motor no hace cumplir permisos por puesto: quién decide la carga de un vuelo (dueño, asistente, gerente o, si no hay nadie más, el piloto) lo dice la cultura.
- **Cultura inicial:** al crear la partida el dueño describe en sus palabras la empresa (rubro y cómo le gusta trabajar); el proveedor la une con una **plantilla del rubro**. Si no escribe nada, nace solo de la plantilla. Las organizaciones simuladas nacen igual, con una descripción inventada por el proveedor con variedad.
- **La empresa nace con un asistente** (ya no con RRHH) y desde ahí se arma el equipo. Nace **sin nave**: la primera decisión del equipo es conseguirla, hablando con un astillero o un arrendador simulado, pagando con el préstamo inicial.
- **Las organizaciones simuladas** (clientes, banco, arrendador, astilleros, talleres, estaciones, productores, gobierno) las **genera el proveedor al crear la partida a partir del rubro**.
- **Salud de la economía (26/12/2026):** un **tablero económico** en el panel del administrador (total de créditos, cuánto tiene cada tipo de organización, flujo del último mes y entre pares), una **prueba que cuida el total** (la suma de todo el dinero es igual a la del reparto inicial en cada paso) y **perillas** como único mecanismo de ajuste (cuánto gasta el gobierno, tasa del banco, consumo final), sin reglas automáticas que lo corrijan. Qué hace el gobierno con lo recaudado lo decide su contacto según su cultura.
- **Herramientas básicas de logística (26/12/2026):** calculadora de salidas, calculadora de carga, consulta de combustible (estaciones, stock, precios y alcance) y libro de cuentas (caja, deudas y acuerdos abiertos). Todas con la misma precisión por ahora; otros rubros traen las suyas con datos.
- **Mundo inicial (26/12/2026):** unas doce organizaciones fijas más de cuatro a seis clientes según el rubro. Fijas: gobierno, banco, arrendador, taller, dos astilleros con series distintas, dos productores de combustible (Tierra y Luna), dos estaciones de carga (orbital terrestre y orbital lunar), dos lanzadoras (Tierra y Luna) y una organización de consumo final. Las plantillas de cultura por rubro las escribe Claude con sentido común del oficio.
- **Miembro de contacto:** toda organización simulada tiene uno, que es una **persona completa** generada por el proveedor de personas, con personalidad y plata propia. Duerme hasta que alguien le escribe o hasta que su organización tiene una necesidad.
- **Directorio completo:** desde el primer día el buscador de Canales lista todas las organizaciones, por nombre y tipo, y se puede escribirle a cualquiera por su contacto. Los miembros de la empresa usan el mismo directorio y hablan directamente con quien decidan, según su cultura.
- **Necesidades con causa.** Los clientes no piden por sorteo del mundo. Cada organización simulada tiene su propio consumo o producción y calcula cuánto le queda y cuándo se le acaba. Cuando le falta o le sobra algo, su miembro de contacto se despierta y pide transporte; la urgencia sale de cuánto le queda de verdad. El azar queda solo para los imprevistos del entorno.

### 1.3 Dinero, impuestos y banco

- **La plata se conserva.** Cada movimiento tiene dos puntas y el total es **cerrado**. La creación de plata ocurre **una sola vez, al generar el mundo**: el proveedor crea el total y lo reparte entre las organizaciones (incluido el banco, con una reserva grande) y un saldo chico para cada persona.
- **Crédito inicial = préstamo del banco**, de **700.000 créditos al 0,5 % mensual fijo** (Isidoro, 26/12/2026; valores de partida, se recalibran jugando). El monto sale de una nave usada barata (unos 25 meses del alquiler de 20.000, o sea 500.000) más seis meses de colchón operativo (150.000); el alquiler a un arrendador sigue siendo una alternativa más barata para empezar. Como al principio no hay con quién negociar, los términos son los estándar del banco. Qué pasa si no se paga lo decide el banco según su cultura, sin regla fija.
- **La caja vive en el proveedor de organizaciones.** El motor emite movimientos y la capa de entrada los aplica en una transacción; el proveedor valida fondos. El dueño **no tiene saldo propio**. Las personas tienen plata propia en su ficha (proveedor de personas).
- **Gobierno:** organización con **caja y política**, una sola jurisdicción (todo el sistema solar; en el futuro varias). **Gasta**: paga sueldos a su gente y contrata servicios (por ejemplo, como cliente de transporte), para que la plata vuelva a circular y no se drene.
- **Impuesto: 10% fijo sobre todo, simplificado por ahora.** En las compras lo paga el **comprador**, encima del precio y como línea aparte visible (es parte de lo que se compra). Los **sueldos**: el trabajador paga su 10% al gobierno y la empresa paga exactamente el sueldo; no lo retiene la empresa. Los movimientos contra el mundo no pagan impuesto. Si no alcanza para precio más impuesto, se rechaza la operación entera.
- **Banco como capa propia**, la última antes de las pruebas. Quién habla con el banco depende del miembro, la cultura y lo que diga el dueño. Las condiciones de un crédito salen de la charla con el empleado del banco, con un **techo duro de deuda total de 1.000.000 de créditos** (decidido por Isidoro el 27/12/2026; antes eran seis meses del gasto mensual, que dejaba el préstamo inicial por encima del techo; valor en `packages/contrato/src/topes.ts`). La deuda y los días de atraso los calcula el banco (proveedor de organizaciones), no el motor.
- **Acuerdo único.** Un solo tipo de registro para préstamos, transporte de un cliente, alquileres y compras de activos: **campos duros** que el sistema entiende (partes, carga, origen y destino, monto, línea de impuesto, fechas límite) más **cláusulas en lenguaje natural** que los miembros negociaron. El proveedor calcula el estado (entregado, atrasado, cuánto) con los eventos del motor; las consecuencias de un atraso o incumplimiento las deciden las personas.

### 1.4 Imprevistos y pruebas

- **Tres imprevistos iniciales**, todos con causa física y disparador natural (probabilidad en el tiempo, con semilla determinística): **tormenta solar** (afecta comunicaciones y puede dañar naves expuestas según su blindaje), **falla de un componente** (un defecto latente se activa con el uso) y **escasez de combustible** (un productor pierde producción). El **administrador puede forzar** cualquiera, eligiendo tipo, objetivo y momento.
- **Administrador y cuenta de prueba son lo mismo:** el administrador se identifica por uid, sin exigir Google, y ve y hace lo que un jugador normal no. La cuenta de prueba de Claude debe ser administradora.
- **Pruebas completas en el navegador** después de cada construcción grande (solo el cambio, si es chico): iniciar sesión con la cuenta de prueba, borrar su mundo, crear uno nuevo, acelerar el tiempo, probar todos los aspectos y jugar como dueño respondiendo a los miembros que escriben.

## 2. Proveedor de activos (propuesta)

- Un paquete propio, gemelo del de personas: dominio, contrato y colección en Firestore. No importa nada del juego; solo `entrada` conecta los módulos. El nombre es genérico para servir a otros rubros.
- **Capacidades en vez de clases.** Un activo es una combinación de capacidades: propulsión, bodega, tanque, surtidor, taller, excavar, aterrizar, cálculo. Cada capacidad publica funciones que los miembros ven en su catálogo (idea 14). Un tipo nuevo se agrega con datos, no con código.
- **Unidades generadas.** Cada unidad nace de una serie con desgaste inicial y defectos latentes ocultos, y guarda su historial de usos, quemados, averías y reparaciones. El desgaste y las roturas son eventos de la agenda, con el azar entrando por parámetro.
- **Límite con el motor.** El proveedor es dueño de lo que el activo **es**: especificación, tanque, combustible actual, condición e historial. El motor es dueño de **dónde y cuándo**: órbita o superficie, ventana, tiempo. Conversan por contrato: el motor pregunta si una nave puede hacer cierto cambio de velocidad con su carga, y el proveedor responde cuánto propelente gasta, cuánto se desgasta y si algo falla.
- La nave de hoy (`Activo` en `packages/motor/src/nucleo.ts`) pasa a ser una referencia, con su posición en el motor y sus características en el proveedor.
- **Atmósfera:** aproximarla con una pérdida fija de delta V por cuerpo. Presupuestos de orden de magnitud: unos 9 a 10 km/s de la Tierra a órbita baja y unos 2 km/s de la Luna.

## 3. Recorrido del combustible (propuesta)

Nace en la reserva natural de un productor, pasa a las estaciones, de ahí a los tanques de las naves y otros activos, y se gasta en los quemados. Cada paso es una transferencia: baja un tanque y sube otro. Solo la reserva natural lo entrega y solo el quemado lo destruye, así que se puede testear que lo que salió de las reservas sea igual a lo que hay más lo que se quemó.

- **Carga:** función de la capacidad de surtidor. Pide que nave y estación estén en el mismo lugar, combustible compatible y lugar en el tanque. Cuánto cargar lo decide el piloto, el precio lo pone el dueño de la estación (negociable), y el pago va de la empresa de la nave a la de la estación con su impuesto. El motor solo valida y ejecuta.
- **La estación lunar** se abastece con vehículos desde la Tierra, y su precio más alto sale del costo de esos viajes.
- **Mecanismo de límite:** reservas finitas y ritmos máximos; el precio sube al bajar el stock.

## 4. Vuelos y negociación (propuesta)

- **El vuelo se separa del pedido:** una nave, un piloto, una ruta y una lista de acuerdos de varios clientes. Los pedidos esperan en la estación orbital. Cuándo sale lo decide el piloto; qué carga entra lo decide quien la cultura indique.
- **Ventana y desalineación:** el motor sabe calcular cuándo se abre la ventana y cuánto delta V exige salir en otro momento, y responde cuando se lo preguntan.
- **Negociación:** el pedido nace como solicitud del cliente simulado, con su urgencia y su máximo, a través de su miembro de contacto. Un miembro cotiza y contraoferta por charla. No hay fórmula de precio; el motor solo valida masa y cupo y registra el acuerdo.
- **Demora de señal:** un piloto lejos puede tener que decidir solo, sin esperar al dueño.
- **Circulación de la plata:** además del gobierno que gasta, las organizaciones simuladas se venden entre sí y existe una **organización de consumo final** con personas que cobran y compran, para que el círculo se cierre.

## 5. Esqueleto común de los proveedores (propuesta)

Los tres proveedores (personas, activos, organizaciones) comparten la forma: contrato, identificador, ficha propia, historial y `entrada` como único conector. Conviene extraer el esqueleto cuando existan los tres.

## 6. Orden de construcción (propuesta)

Todo en una rama local con commits por capa, tests en verde en cada una; un solo push, un solo PR, un solo merge y un solo despliegue al final.

1. **Dinero y organizaciones:** proveedor de organizaciones (privada y gobierno), caja, reparto inicial, impuesto, préstamo inicial y arranque con asistente.
2. **Activos:** proveedor, series por astillero, herramientas como activos.
3. **Combustible:** productores, estaciones, reserva finita.
4. **Modelo de vuelo único:** superficie y órbita, calculadora de salidas, orden de salida.
5. **Acuerdos y negociación**, con varios pedidos por vuelo.
6. **Organizaciones simuladas completas:** contacto, directorio y buscador en Canales, necesidades con causa.
7. **Banco** como capa final.
8. **Imprevistos forzables** y herramientas del administrador.
9. **Prueba completa en el navegador.**

## 7. Preguntas abiertas

Ninguna de diseño (26/12/2026). Los valores de partida (préstamo, tasas, precios de naves y combustible, consumos) se recalibran jugando con el tablero económico.

## 8. Lo construido (27/12/2026) y límites conocidos

Se construyó todo junto, en capas, con un solo PR. Los valores numéricos son **(propuesta)**: puntos de partida para recalibrar con el tablero económico.

- **Dinero:** economía cerrada (20.000.000 de créditos creados una sola vez), transferencias de dos puntas, impuesto del 10 % que paga el comprador. El administrador ve el total y por tipo de organización en el tablero.
- **Activos y combustible:** series por astillero, combustible conservado (reserva → productor → estación → nave → quemado). Una partida nueva trae solo un asistente; la nave se consigue por el miembro (`conseguir-nave`).
- **Vuelo único y acuerdos:** varios pedidos por vuelo; acuerdos con cláusulas en texto libre; alquiler mensual de 4 % (propuesta).
- **Organizaciones simuladas:** cada una tiene su empresa y un miembro de contacto, aparecen en Canales; los clientes piden por necesidad con causa (Selene).
- **Banco:** préstamo inicial de 700.000 al 0,5 % mensual como acuerdo; los miembros pueden pedir (`pedir-prestamo`) y pagar (`pagar-prestamo`) con topes duros; el atraso lo calcula el banco y no tiene consecuencia automática (deciden las personas).
- **Imprevistos:** tormenta solar, falla de componente y escasez de combustible, con probabilidad diaria determinística (semilla del mundo) e idempotentes por id; el administrador puede forzarlos.

Límites conocidos: la calculadora llega a los miembros como datos ya calculados en su contexto; cuando una acción que el miembro dijo que haría no se puede hacer (el banco rechaza un préstamo, falla una carga de combustible) el juego lo despierta a los 30 segundos con el motivo para que le cuente la verdad al dueño (arreglado el 27/12/2026; el mensaje que ya había escrito no se corrige); las naves varadas reintentan volver cada 24 h; el vuelo de regreso es un cambio de estado más quema; no hay regateo de precios con organizaciones simuladas (precios de lista y cláusulas libres); los miembros todavía no le escriben solos a los contactos simulados; Orbital Sur aún no es cliente; el interés se cobra al leer el mundo; las "perillas" del administrador (gasto del gobierno, tasa del banco, consumo final) **no** se implementaron (nadie las pidió todavía).

Administración (27/12/2026): Empresas muestra la caja verdadera del proveedor de organizaciones; las empresas e-orbital y e-selene son la cara de las organizaciones clientes (o-cliente-2 y o-cliente-1) y no están fuera de la economía. La clave de API de Firebase del navegador quedó restringida a light-delay.web.app y light-delay.firebaseapp.com.

## 9. La charla en dos pasos: acuse y despertar con el resultado real (decidido por Isidoro, 26/12/2026)

Problema: el miembro escribía su mensaje y su acción en una sola llamada, antes de saber si la acción se podía hacer, y afirmaba resultados que no eran (por ejemplo, "préstamo acreditado" cuando el banco había rechazado).

Decisión (Isidoro): partirlo en dos, con acuse, reutilizando el despertador propio que ya existe.
1. El miembro responde con un **acuse corto y natural** ("dale, me pongo con eso") que no dice si salió ni cómo. Lo pide la instrucción de la charla.
2. El motor ejecuta la acción. Pase lo que pase (se hizo o no se pudo), el juego agenda un **despertador propio a los 30 segundos** con una nota con el resultado real (el motivo, si se rechazó).
3. Al despertarse, el miembro ve la situación actual (caja, deudas, naves) y **cuenta cómo salió**, con su forma de ser.

Pendiente de validar (Isidoro lo pidió): que el acuse y el aviso posterior **no suenen robóticos**; se valida jugando en producción. Queda como mejora posible adelantar al contexto lo que el motor ya sabe que va a fallar (propuesta).

## 10. Todas las personas salen del proveedor; el género se sortea (decidido por Isidoro, 27/12/2026)

- **Decidido:** todas las personas del juego nacen del proveedor de personas, incluida la persona de contacto de la minera lunar (antes la nombraba el pedido del ecosistema, siempre como "jefa", con una lista de respaldo de seis nombres de mujer). El ecosistema ahora pide solo los nombres de las dos empresas; el contacto de la minera es un alta pendiente con el puesto neutro "Responsable de planta". Los mundos ya creados no cambian.
- **Decidido:** el género lo sortea el proveedor (azar propio y determinístico por mundo y persona) y se le pasa al modelo como dato del pedido de identidad. La personalidad en palabras ya no está en femenino ("es muy cuidadosa", "es prolija"), que era lo que empujaba al modelo a nombres de mujer.
- **Decidido:** el acuse de la charla no copia una fórmula ni un idioma: el miembro lo escribe con sus palabras y en el idioma en que le hablan; el seguimiento cuenta solo lo que se pidió.
- **Pendiente (no pedido):** sortear también el origen; multilenguaje de todo el andamiaje (prompts y notas internas siguen en castellano).

## 11. Clientes simulados con el mismo mecanismo, mundo borrado de verdad y app en vivo (decidido por Isidoro, 27/12/2026)

- **Decidido:** Orbital Sur tiene que pedir transporte igual que Selene. El motor tenía fijo un solo cliente (`CLIENTES = [e-selene]`) y el estado de existencias solo existía para ella: era un atajo de diseño, no libre albedrío. Ahora todo cliente simulado tiene un perfil (dónde está, qué gasta, qué acumula, con qué arranca) y la misma cuenta de necesidades; pide el que tiene la necesidad más urgente, y quien se comunica en su nombre es su persona de contacto. Los perfiles de arranque son valores de partida **(propuesta)** para calibrar jugando.
- **Decidido:** borrar un mundo borra también lo que guardan los proveedores de organizaciones y de activos (antes solo el de personas), y cada partida tiene su propia semilla para los sorteos de las personas. Causa del asistente con el mismo nombre al recrear el mundo: mismo id de mundo, mismos sorteos, restos de proveedores.
- **Decidido:** la app se pone al día sola mientras está abierta (cada 30 s como máximo) y el motor programado pasa cada minuto (antes cada 10): lo que un miembro cuenta después de hacer algo (el seguimiento de la charla en dos pasos) sale de ese despertar y tardaba hasta diez minutos.
- **Decidido y construido (ver sección 12):** los miembros escriben solos a los contactos simulados y regatean precios según cómo es cada persona, sin reglas fijas.

## 12. Miembros que hablan con contactos, regateo, perillas y borrado completo (decidido por Isidoro, 27/12/2026)

- **Decidido:** un miembro puede escribirle por iniciativa propia a la persona de contacto de otra organización (función `escribir-al-contacto`, ofrecida en la charla y cuando se le avisa de un pedido). Quién lo hace, cuándo y qué dice lo decide cada miembro: no hay regla. El mensaje viaja con la demora de señal según dónde está cada uno.
- **Decidido (se aceptó la propuesta):** la conversación vive en un **canal propio entre el miembro y el contacto** (`conv-<miembro>-<contacto>`), que el dueño puede leer y no escribir; no lo interrumpe.
- **Decidido (se aceptó la propuesta):** el contacto contesta como persona del proveedor, al despertarlo la pasada del motor (cada minuto). Lo que le escribe el miembro le llega como dato de un tercero, no como orden. Decide solo si acepta, contraoferta o dice que no, según su cultura y su criterio. Si quiere cambiar lo que paga un pedido abierto de su organización usa `fijar-pago-del-pedido`: así se regatea. La respuesta vuelve al miembro como un despertador propio con una nota (el mismo patrón de la charla en dos pasos) y él sigue como le parezca (aceptar, contestar, contarle al jefe).
- **Topes de seguridad (en `topes.ts`, no son reglas de juego):** hasta 10 mensajes esperando respuesta, 600 caracteres por mensaje, pago de un pedido entre 1 y 500.000 créditos, hasta 5 cambios de pago por pedido. El motor solo valida que el pedido siga abierto y sea de la organización del contacto.
- **Perillas del administrador (decidido el 26/12, construido ahora):** en la pantalla de administración, con un mundo abierto: gasto del gobierno y consumo final (mueven plata con dos puntas hacia las organizaciones simuladas que venden algo: el total de créditos se conserva y repetir una acción no la duplica) y tasa del banco (el banco no presta por debajo de esa tasa a los préstamos nuevos). Sin reglas automáticas que corrijan la economía.
- **Decidido:** borrar un mundo borra todo: el mundo, los tres proveedores y los respaldos. Lo del usuario que no es del mundo (cuota de IA, dispositivos, reloj del administrador) se queda a propósito: borrarlo permitiría saltearse los topes. Si la app abierta en otro dispositivo se entera de que ya no hay mundo, limpia su caché local y se recarga una vez.
- **Decidido (27/12/2026, noche):** no hay conversaciones de grupo. Cada par de personas tiene su canal privado. Cualquier persona le puede escribir a cualquier otra, y un contacto puede hablar con muchos otros contactos, cada uno por su canal.
- **Decidido y construido:** los contactos se despiertan por su cuenta (primer despertar sorteado entre 1 y 4 días, repartido por persona; después cada uno pide cuándo volver, y si no pide, a los 3 días). Cuando se despiertan ven a los otros contactos y su propia situación (pedidos abiertos) y deciden si le escriben a alguien, si cambian el pago de un pedido o si no hacen nada. La respuesta le llega al que escribió como nota para su próximo despertar, que se adelanta. Cotas de costo de IA (no de conducta): nunca antes de 6 horas ni después de 30 días.
- **Decidido (provisorio):** cada persona ve solo los canales donde participa, pero por ahora el jugador también puede leer las conversaciones privadas de los demás, sin escribir, para ver cómo se comportan. La lista de Canales las separa: "Tus canales" y "Conversaciones privadas de otros". Probablemente en la versión final salgan de la vista del jugador.
- **Pendiente (no pedido):** que los miembros del equipo reciban lo que otro contacto les escribe sin que ellos hayan empezado la charla (hoy solo se contesta a quien escribió primero).
