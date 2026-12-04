# Una sola app para todos los rubros: estructura común + módulos

Decidido el 03/12/2026 como enfoque: **no se hace una app por rubro**. Es la misma app; lo que cambia es qué módulos usa la pestaña Operaciones y cómo se llaman las cosas. El catálogo concreto de módulos es **(propuesta)** y crece con el tiempo.

## Lo que es igual para cualquier rubro (~70 % de la app)

Hoy (parte y decisiones), Canales, Equipo, Legajo, Empresa (caja, gasto, metas), decisiones con plazo, demora de señal, telemetría de activos con sensores.

## Lo que cambia: Operaciones

Toda pantalla de un trabajo tiene dos mitades:

- **Arriba, un módulo propio del rubro** (ej. trayectoria en logística).
- **Abajo, datos genéricos de cualquier trabajo:** cliente, estado, plazo, activos y gente involucrada, cobro, costo, margen.

| Rubro | Un "trabajo" es… | Activo | Módulo propio |
|---|---|---|---|
| Logística | un viaje | nave | trayectoria + mapa orbital |
| Astillero y taller | una orden de reparación | bahía / hangar | grilla de bahías + diagnóstico de la nave del cliente |
| Minería lunar | una campaña de extracción | excavadora, planta | producción (t/día) + inventario |
| Banco (simulado) | una solicitud de crédito | la cartera | riesgo + cartera de préstamos |

## Catálogo de módulos (propuesta)

- **Mapa orbital** — vista general de activos y lugares.
- **Trayectoria** — un viaje calculado con mecánica orbital real (TLI, LOI, etc.).
- **Grilla de bahías** — qué hay en cada bahía/hangar, estado y plazo.
- **Diagnóstico** — fallas, tareas y repuestos de un activo en reparación.
- **Producción** — ritmo de extracción o fabricación y su historial.
- **Inventario** — stock por producto y ubicación.
- **Cartera** — préstamos, saldos, riesgo.
- **Telemetría** — datos en vivo de cualquier activo con sensores (con su Δt).
- **Línea de tiempo** — hitos del trabajo (salida, llegada, entrega, cobro).

## La plantilla de rubro

Cuando el jugador describe su empresa, la IA arma la plantilla **eligiendo del catálogo cerrado**, no inventando pantallas. La plantilla define:

- **Nombres:** cómo se llaman los trabajos ("viajes", "órdenes", "campañas"), los activos ("naves", "bahías", "excavadoras") y los lugares.
- **Módulos:** cuáles usa Operaciones y en qué orden.
- **Activos y lugares iniciales.**
- **Tipos de trabajo** y qué datos genéricos aplican.

Esquema orientativo (propuesta):

```json
{
  "rubro": "astillero-taller",
  "nombres": { "trabajo": "orden", "trabajos": "órdenes", "activo": "bahía", "activos": "bahías" },
  "operaciones": { "vistaGeneral": ["grilla-bahias", "lista-trabajos"], "detalle": ["diagnostico", "linea-de-tiempo"] },
  "activosIniciales": [{ "tipo": "bahia", "cantidad": 2, "lugar": "estacion-karman" }],
  "tiposDeTrabajo": ["revision", "reparacion", "reacondicionamiento"]
}
```

Si un rubro necesita algo que el catálogo no tiene, se **agrega un módulo nuevo al catálogo** y queda disponible para todos.
