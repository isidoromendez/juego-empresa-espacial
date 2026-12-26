# Arquitectura de activos (proveedor de activos, combustible y vuelos)

> **Estado: charla por voz con Isidoro del 26/12/2026. Nada de esto está implementado.** Desarrolla la [idea 16](ideas.md#16-fases-del-vuelo-con-física-real-combustible-ventana-quemados-y-crucero) y continúa el planteo de "Modelos de Activos" de [arquitectura-miembros-y-modelos.md](arquitectura-miembros-y-modelos.md).
>
> **Cómo se marca cada cosa:** **Decidido por Isidoro** = lo dijo él. **(propuesta)** = lo propuso Claude y todavía no lo confirmó. Nada pasa a [decisiones.md](decisiones.md) hasta que él lo cierre.

## 1. Decidido por Isidoro (26/12/2026)

- **Combustible por nave.** Es un recurso de cada nave, no de la empresa, y vive en la nave (en el proveedor de activos).
- **Cuánto combustible carga lo decide el piloto**: el necesario y no de más, porque más combustible es más masa que mover.
- **El combustible no aparece solo.** Se carga en una **estación de carga**. Hay una orbital en la Tierra y otra en la Luna; la terrestre es más barata, porque el combustible lunar hubo que llevarlo. Un vehículo de superficie puede cargar en una estación de superficie.
- **La estación de carga también es un activo**, con su propio tanque, y puede pertenecer a otra empresa. Es el único tipo de activo que saca combustible del mundo; los demás lo sacan de estaciones.
- **Las naves nunca tocan suelo.** Se construyen y operan en órbita. La carga sube y baja de la superficie en otros vehículos (Tierra–órbita y Luna–órbita) y se transfiere a la nave en órbita.
- **Una nave puede llevar varios pedidos de varios clientes en un mismo vuelo.**
- **Los precios se negocian.** Los miembros negocian el precio de la carga con los clientes según la disponibilidad de transporte y el apuro del cliente. El cliente es un personaje más, como los postulantes.
- **Salir desalineado de la órbita gasta más combustible** (más cambio de velocidad).
- **Las naves no son fijas.** Hay muchos tipos, muchas unidades iguales y otras distintas, con sus problemas, roturas e historial de reparaciones.
- **Se necesita un proveedor de activos**, como el de personas: genera activos para las empresas (naves, vehículos de transporte orbital, estaciones, talleres, y en otro rubro una excavadora).
- **Proveedor de organizaciones** (nombre que reemplaza a "proveedor de organizaciones"). Una organización puede ser **privada** (una empresa) o **gobierno**. Hoy no hay más tipos.
- **Gobierno (26/12/2026):** una organización especial con **caja y política**, sin miembros por ahora. Una sola jurisdicción, que es todo el sistema solar; en el futuro puede haber varios gobiernos con jurisdicciones distintas. Cobra un **impuesto fijo del 10%** sobre las operaciones comerciales y por ahora solo lo **acumula**; qué hace con la plata se verá después.
- **Quién paga el impuesto:** **el comprador**, a la vista y por transparencia. El impuesto es parte de lo que se compra, no un costo oculto que el vendedor traslada al precio.
- **Las empresas simuladas** también pagan, y cada una tiene un **miembro de contacto**: la persona que atiende cuando el jugador quiere hablar con esa empresa. El jugador lo ve en **Canales**, que necesita un **buscador**.
- **Sin migración de mundos:** no hay jugadores activos y se está construyendo el juego, así que los mundos creados se borran cuando haga falta.
- **Reserva de combustible del mundo:** **limitada y muy grande**, para que hoy no se note, pero el mecanismo de limitación tiene que existir.
- **La cultura se va moldeando** con lo que dice el dueño y con los usos y costumbres de los miembros (26/12/2026). Hace falta además un **proveedor de organizaciones**, porque hoy no hay dónde viva.
- **Quién decide qué es cultura de la empresa, no regla fija.** Cuánta carga lleva un vuelo lo decide el miembro al que la cultura de la empresa se lo asigna: el dueño, el asistente, un gerente o, si no hay nadie más, el piloto. Es conocimiento compartido que todos los miembros conocen, para que haya una especie de sentido común. El piloto no se ocupa de si llega un pedido nuevo, pero por cultura y no por regla. Vale igual para cualquier otro miembro según sus obligaciones.

## 2. Proveedor de activos (propuesta)

- Un paquete propio, gemelo del de personas: dominio, contrato y colección en Firestore. No importa nada del juego; solo `entrada` conecta los módulos. El nombre es genérico para servir a otros rubros.
- **Capacidades en vez de clases.** Un activo es una combinación de capacidades: propulsión, bodega, tanque, surtidor, taller, excavar. Cada capacidad publica funciones, que los miembros ven en su catálogo (idea 14). Un tipo nuevo se agrega con datos, no con código.
- **Unidades generadas, no copias.** Cada unidad nace de un modelo de fábrica con tolerancias, desgaste inicial y defectos latentes ocultos. Guarda su historial de usos, quemados, averías y reparaciones. El desgaste y las roturas son eventos de la agenda, con el azar entrando por parámetro.
- **Límite con el motor.** El proveedor es dueño de lo que el activo **es**: especificación, tanque, combustible actual, condición e historial. El motor es dueño de **dónde y cuándo**: órbita, ventana, tiempo. Conversan por contrato: el motor pregunta si una nave puede hacer cierto cambio de velocidad con su carga, y el proveedor responde cuánto propelente gasta, cuánto se desgasta y si algo falla.
- La nave de hoy (`Activo` en `packages/motor/src/nucleo.ts`: matrícula, modelo como texto, estado, ubicación, trayectoria y piloto) pasaría a ser una referencia, con su posición en el motor y sus características en el proveedor.

## 3. Recorrido del combustible (propuesta)

El combustible nace en el mundo, pasa a los tanques de las estaciones, de ahí al de las naves y otros activos, y se gasta en los quemados. Cada paso es una transferencia: baja un tanque y sube otro. Solo el mundo lo crea y solo el quemado lo destruye, así que se puede testear que lo que entró sea igual a lo que hay más lo que se quemó.

- **Reserva del mundo:** una por cuerpo celeste, en el entorno y no en el proveedor, porque es un recurso y no un activo. Primera versión: **limitada pero muy grande**, que se repone despacio; si baja, sube el precio de origen. Decidido por Isidoro: es limitada.
- **La estación lunar** no tiene reserva propia: se abastece con vehículos desde la Tierra, y su precio más alto sale del costo de esos viajes, sin una regla que lo diga. El hielo lunar sería una segunda reserva más adelante.
- **Carga:** función de la capacidad de surtidor. Pide que nave y estación estén en el mismo lugar, que el combustible sea compatible y que haya lugar en el tanque. Cuánto cargar lo decide el piloto, el precio lo pone el dueño de la estación (negociable) y el pago va de la empresa de la nave a la de la estación. El motor solo valida y ejecuta.

## 4. Vuelos, negociación y cultura (propuesta)

- **El vuelo se separa del pedido:** una nave, un piloto, una ruta y una lista de pedidos de varios clientes. Los pedidos esperan en la estación orbital. Cuándo sale lo decide el piloto; qué carga entra lo decide quien la cultura de la empresa indique.
- **Ventana y desalineación:** el motor calcula cuándo se abre la ventana. Salir antes, con el plano desalineado, pide más cambio de velocidad y más propelente, y ese gasto entra en el costo del vuelo. Esperar o adelantarse lo decide quien opera.
- **Negociación:** el pedido nace como solicitud de un cliente con su urgencia y su máximo. Un miembro cotiza y contraoferta por charla. El motor le da **datos para decidir**: el combustible extra que causa el pedido, el cupo libre, la próxima ventana y cuánto cuesta salir ya. No hay fórmula de precio. El motor solo valida masa y cupo y registra el trato.
- **Cultura de la empresa (propuesta):** un conocimiento compartido de la empresa, escrito en lenguaje natural, que entra en el contexto de **todos** los miembros como un dato más para decidir. Dice cosas como quién decide la carga de un vuelo o de qué se ocupa cada puesto. El motor **nunca** lo hace cumplir: no hay permisos por puesto. Cualquier miembro puede llamar a cualquier función; que lo haga o no depende de su puesto, su personalidad y esa cultura, y las consecuencias (relaciones, quejas) las pone el juego, no una regla. Nace de la plantilla del rubro y de lo que agregue el dueño (se une con los lineamientos de la [idea 7](ideas.md#7-lineamientos-del-dueño-para-la-empresa)) y se transmite en la inducción de RRHH.

## 4 bis. Proveedor de organizaciones (propuesta)

**Hoy:** la empresa es un registro mínimo dentro del documento del mundo (`DatosMundo.empresas`, en `packages/motor/src/nucleo.ts`): id, nombre, rubro, dueño (`null` si es simulada) y finanzas. Todo lo demás de la empresa (pedidos, avisos, decisiones, canales) está suelto en el mundo. No tiene cultura, memoria ni historial propios.

**Propuesta (los dos tipos, privada y gobierno, los dijo Isidoro):** un tercer proveedor, gemelo del de personas y del de activos, con su paquete, su contrato y su colección. Sería dueño de lo que la empresa **es**:

- identidad (nombre, rubro, dueño);
- **cultura**, escrita en lenguaje natural, con dos fuentes: lo que dice el dueño (los lineamientos de la idea 7) y los usos y costumbres de los miembros. Se mueve con el mismo mecanismo que la memoria de los miembros: una lectura periódica del historial de la empresa propone cambios, y el dueño puede cambiarla directamente. Cada línea tiene su origen y su vigencia;
- historial de hechos de la empresa;
- relaciones con otras empresas (clientes, dueños de estaciones, competidoras).

Las empresas **simuladas** (clientes, dueños de estaciones) las genera el mismo proveedor, cada una con su cultura, y los clientes personaje pueden pertenecer a una.

**Miembro de contacto (Isidoro, 26/12/2026):** toda organización simulada tiene un miembro que atiende cuando el jugador la contacta. Aparece en Canales, donde se agrega un buscador para encontrarlo.

**Esqueleto común:** los tres proveedores comparten la forma (contrato, identificador, ficha propia, historial, `entrada` como único conector). Conviene extraer ese esqueleto cuando existan los tres y no antes.

**La caja vive en el proveedor de organizaciones (propuesta, corrige la inclinación anterior).** El dinero es de la empresa, igual que el combustible es de la nave. El mundo no lo toca: el motor, cuando ejecuta un pedido, un sueldo o una compra de combustible, **emite movimientos** (cobrar, pagar, transferir) y la capa de entrada los aplica en el proveedor, dentro de una transacción. Una transferencia entre dos empresas, como pagar combustible a la estación de otra, es atómica porque ambas están en la misma colección. El proveedor valida que haya fondos al aplicar el movimiento. Costo a tener en cuenta: el motor decide con una foto de la caja y puede quedar un poco vieja, así que la validación final es la del proveedor.

## 4 ter. Gobierno e impuestos

**Cómo está hoy** (`packages/motor/src/economia.ts`): la tasa del 10% ya existe (`tasaImpuesto`), pero el motor la **descuenta de lo que cobra la empresa** y esa plata desaparece, porque no hay a dónde ir. Los conceptos de movimiento que hay hoy son sueldos, alquileres, cobro, impuesto, rescate, indemnización y reparación.

**Lo decidido cambia dos cosas:** el impuesto lo paga el comprador **encima del precio**, como línea aparte y visible, y va a la caja del gobierno.

- **Mecánica (propuesta):** el motor sigue aplicándolo sin decisiones, como la física. Cuando emite un movimiento comercial, mira la política del gobierno (tasa 10%, dato del gobierno y no una constante del código) y emite un segundo movimiento hacia su caja. Al comprador se le debita el precio más el impuesto.
- **Si no alcanza la plata para el total:** se rechaza la operación entera, porque el impuesto es parte de lo que se compra. (Isidoro dejó esto a criterio de Claude.)
- **Efecto en la economía, para rehacer:** hoy la empresa se queda con el 90% de lo facturado. Con el comprador pagando, la empresa recibe el 100% del precio acordado y el cliente paga el 110%. Los ingresos de la empresa suben y hay que recalcular el balance (idea 13).
- **Qué operaciones pagan (propuesta, a confirmar):** las **comerciales**, o sea las que tienen un comprador y un vendedor de un bien o servicio: el cobro de un pedido, la compra de combustible, las reparaciones, los alquileres y la compra de activos. No pagarían los sueldos (el que cobra es una persona, no una organización), las indemnizaciones ni el rescate, porque no son compras. Falta que Isidoro confirme si los sueldos pagan.
- **Organizaciones simuladas:** pagan con el mismo mecanismo.

## 5. Etapas (propuesta)

1. Proveedor de organizaciones mínimo (privada y gobierno con caja, identidad y cultura), con el impuesto del 10% pagado por el comprador. Sin migración: se borran los mundos.
2. Proveedor de activos con un solo tipo (nave transorbital con tanque) y migración de la nave actual.
3. Estaciones de carga con precio, reserva del mundo y carga a cargo del piloto.
4. Vuelo con varios pedidos y cultura de la empresa en el contexto de los miembros.
5. Ventana de salida y desalineación.
6. Organizaciones simuladas con miembro de contacto, buscador en Canales y negociación de precios con clientes como personajes.
7. Fases visibles con avisos del piloto.
8. Más adelante: averías, talleres y astilleros que construyen activos.

## 6. Preguntas abiertas

- Cultura inicial: cómo nace la primera versión (plantilla del rubro más lo que diga el dueño); luego se moldea sola.
- Cómo se migran las finanzas actuales y qué ve el motor de la caja para decidir (una foto al leer).
- ¿Los sueldos pagan impuesto?
- Qué hace el gobierno con lo recaudado (después).
