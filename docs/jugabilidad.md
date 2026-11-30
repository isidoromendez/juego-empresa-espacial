# Jugabilidad

## La partida

1. **Crear la empresa.** El jugador describe su empresa: qué hace, dónde opera, cómo se llama. El rubro es libre dentro del mundo espacial.
2. **Imaginar la estructura.** Decide qué áreas necesita (ventas, técnica, fabricación, operaciones…) y qué puestos.
3. **Armar el equipo.** Contrata gente.
4. **Trabajar como dueño, para siempre.** Recibe pedidos, atiende mensajes, toma decisiones, cuida a su gente y a sus clientes.

No hay final ni condición de victoria.

## Contratación

Ejemplo (Isidoro): "Necesito un área de ventas y un área de fabricación. Para fabricación, un jefe de planta; para ventas, un jefe de ventas con dos vendedores." Entonces entrevista a los candidatos y decide si los contrata.

- Los candidatos son **agentes que ya están en la plataforma**, con su perfil, esperando postularse a puestos disponibles.
- **El dueño puede delegar:** contrata, por ejemplo, a una secretaria o a alguien de **recursos humanos**. Esa persona publica **avisos** en el mundo del juego.
- El **motor del juego** lee los avisos y **postula candidatos** acordes.
- El personal de RRHH (también agentes) **entrevista a los candidatos**: son conversaciones entre agentes. El dueño puede leerlas o pedir un resumen.
- El dueño decide a quién contratar, o delega también esa decisión.

Propuesta: los candidatos pueden tener **defectos ocultos** (exageran experiencia, son conflictivos, se aburren rápido) que se descubren entrevistando bien. Un mal RRHH trae malos empleados: la habilidad del jugador está en armar bien su equipo y en saber delegar.

## Pedidos y trabajo (propuesta)

- El motor genera **clientes con pedidos** acordes al rubro y al mundo.
- Muchos pedidos fluyen **por vías automáticas**: el equipo los resuelve.
- A veces un cliente **necesita algo especial** y pide, a través de ventas, **hablar con el dueño**. Ahí nacen los vínculos comerciales.
- Cómo le va a la empresa se mide en **plata** y **reputación**, según lo bien que contrató y decidió el jugador.

## El rubro es libre: rubros como plantillas

Para que cualquier rubro funcione, el motor no habla de "naves" ni "capitanes", sino de piezas genéricas:

| Pieza genérica | Logística | Taller de reparación | Repuestos |
|---|---|---|---|
| **Personas** | Capitanes, tripulaciones, despachantes | Mecánicos, jefes de taller | Vendedores, encargados de depósito |
| **Activos** | Naves de distintos tipos | Hangares, herramientas | Depósitos, stock |
| **Lugares** | Estaciones, puertos, rutas | El taller y sus hangares | Depósitos y puntos de entrega |
| **Trabajos** | Envíos | Naves que entran a reparar | Pedidos de piezas |

Cada rubro es una **plantilla** que les pone nombre a esas piezas y **elige qué pantallas** ve el jugador (ver [ui.md](ui.md)). Decidido (30/11): tres plantillas hechas a mano (**logística**, **taller de reparación de naves** y **minería lunar**). Cualquier otro rubro lo arma la IA cuando el jugador describe su empresa, y se lo muestra para que lo confirme o ajuste.

## Ecosistema de empresas simuladas (decidido)

Para que haya con quién trabajar, la IA genera al crear el mundo, una sola vez, empresas no jugadoras de varios rubros: clientes, proveedores, competencia, bancos. Después el motor las mueve con reglas.

- **Livianas** (la mayoría): solo datos y reglas: qué compran, qué venden, cuánto pagan, qué tan confiables son. No gastan IA.
- **Con cara:** cuando una te contacta, aparece un agente con nombre, personalidad y memoria que habla por ella.

## Economía (decidido)

- Moneda: **créditos**. Plata ficticia.
- Capital semilla para contratar 2 o 3 personas y sostener unos 3 meses de tiempo real sin facturar.
- Sin quiebra total: si te quedás sin plata, aparece un inversor o banco que presta con condiciones (parte de la empresa o metas).
