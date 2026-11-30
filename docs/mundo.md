# El mundo

## Época y tono

- **Sistema solar real, desde 2070** (decidido): la fecha del juego es la fecha real + 44 años y avanza en tiempo real. Las posiciones de los planetas salen de efemérides reales. Futuro cercano: la tecnología es casi la actual, pero más barata y madura.
- **Ciencia dura:** nada más rápido que la luz, física y distancias reales.
- Ya es posible crear y explotar recursos en el sistema solar, pero todavía es caro y riesgoso.

## Tecnología disponible (propuesta)

- Cohetes reutilizables baratos para subir desde la Tierra.
- Propulsión nuclear-térmica para los viajes largos, como a Marte.
- Bases chicas y estaciones: no hay ciudades espaciales enormes.

## Geografía económica (propuesta)

| Lugar | Rol en el juego |
|---|---|
| **Órbita terrestre** | El centro del negocio: estaciones, astilleros, puertos de carga, la mayoría de los clientes |
| **La Luna** | Lo cercano y rentable: bases, minería de agua helada en los polos (combustible), helio-3, regolito para construir |
| **Puntos de Lagrange** | Estaciones de paso y depósitos |
| **Marte** | La frontera: cara, lejana, con colonias chicas que dependen de los envíos |
| **Cinturón de asteroides** | La apuesta arriesgada: metales y agua, viajes largos |
| **Lunas de Júpiter y Saturno** | Muy lejos, para más adelante |

Para el MVP conviene arrancar con **órbita terrestre y la Luna**: rutas cortas, así pasan cosas seguido y el jugador no se aburre esperando.

## Distancias, tiempos y señal

Valores aproximados de referencia. El motor los calcula con las posiciones reales de cada momento (decidido):

| Entre | Viaje | Demora de la señal (ida) |
|---|---|---|
| Misma estación | – | Instantánea |
| Tierra ↔ órbita terrestre | Horas | Instantánea en la práctica |
| Tierra ↔ Luna | ~3 días | ~1,3 segundos |
| Tierra ↔ Marte | Meses, solo en ventanas de lanzamiento (cada ~26 meses) | Entre ~3 y ~22 minutos según la posición |
| Tierra ↔ cinturón de asteroides | Meses a años | Decenas de minutos |

La demora depende de **dónde está cada agente en ese momento**: si el capitán todavía no salió y está en la misma estación que tu oficina, la charla es inmediata; si está viajando a Marte, son mensajes que van y vienen.

## Recursos (propuesta)

- **Agua helada**: de los polos lunares y los asteroides. Es agua, oxígeno y, sobre todo, combustible.
- **Helio-3**: lunar, valioso a futuro.
- **Metales**: de los asteroides.
- **Regolito**: para construir en la Luna.
- **Combustible**: lo que más se compra y vende; define qué rutas convienen.

Los precios suben y bajan según la oferta, la demanda y los sucesos del mundo.

## Riesgos que le dan sentido a contratar bien (propuesta)

- Tormentas solares (la tripulación tiene que refugiarse; se demora todo).
- Fallas mecánicas y averías.
- Piratería en las rutas lejanas.
- Huelgas, renuncias, conflictos en el equipo.
- Contratos que se caen, clientes que no pagan.
- Errores de cálculo de logística (perder una ventana a Marte deja una nave parada mucho tiempo).
