# Diseño: interés de crecer y bono por rendimiento (29/12/2026)

Estado: **diseño integral, nada implementado.** Lo que dijo Isidoro está marcado como *decidido*; todo lo demás es *(propuesta)* hasta que lo confirme. Se trabaja con los principios de `docs/arquitectura-activos.md` sección 0 (personas y no reglas, el motor calcula hechos y no asesora, un concepto general antes que piezas sueltas) y con la regla firme de no aplicar parches: todo es un patrón común.

## 1. Qué pidió Isidoro (decidido)

- Los miembros del equipo, en especial el gerente y el asistente, tienen que tener **interés en que la empresa crezca**, como lo tendría una persona, no como una regla.
- El dueño puede dar un **bono por rendimiento** que el miembro valore de verdad, porque lo simulamos como una persona.
- **El bono se mide en ganancia, después de pagos.**
- **El dueño controla el bono.**
- No hay avisos por inactividad de un miembro: no existe un equivalente en el mundo real de quién avisaría (decidido, 29/12/2026).

## 2. El interés de crecer (propuesta)

- Es **un interés más de la ficha de la persona**, con el mismo mecanismo con el que hoy nace el interés de área (`clase: 'area'`). No es una regla del motor ni un permiso por puesto.
- Lo escribe el modelo al dar de alta, con la personalidad delante: un ambicioso lo vive fuerte, un conformista casi nada. Así la proactividad que hoy sale de la personalidad queda apoyada en algo concreto que quiere.
- Se le muestra como dato, igual que el resto de su ficha. Qué hace con él depende del miembro.
- Costo de IA: ninguna llamada nueva; son unas pocas líneas más en el prompt del alta y en la ficha.

## 3. El bono

### 3.1 Qué es (propuesta)

Un **acuerdo** más del modelo general (`docs/arquitectura-activos.md`, 1.3, un solo registro para préstamos, transportes, alquileres y compras), con la persona como contraparte en lugar de otra organización. Tiene campos duros y cláusulas en lenguaje natural, como los demás:

- quién lo da (la empresa) y quién lo recibe (la persona);
- la base de cálculo y el porcentaje, o un monto fijo si se logra un objetivo;
- el período (mensual, junto con el pago de sueldos);
- su estado: vigente, cumplido, cancelado;
- cláusulas libres que negociaron el dueño y el miembro.

Alternativa descartada: solo conversación sin registro. Sin acuerdo, la promesa no existe para el juego y el miembro no la podría verificar (lo mismo que pasó con el crédito que nunca existió).

### 3.2 Cómo se mide (decidido: ganancia después de pagos; el detalle es propuesta)

- La calcula **el motor**, porque es un hecho de la empresa y el motor es el dueño de los hechos económicos (principio 3). Se obtiene de los movimientos que ya existen, con sus conceptos: `cobro` menos `sueldos`, `alquileres`, `impuesto`, `reparacion`, `indemnizacion` y `gasto`.
- **Pregunta abierta:** ¿las cuotas y los intereses de los préstamos cuentan como pagos? La propuesta es que **los intereses sí** (son un costo) y que **el capital prestado o devuelto no** (no es ganancia ni pérdida). Hace falta que Isidoro lo confirme.
- Si en el período la ganancia es negativa o cero, el bono es cero. Nunca se paga de más ni se descuenta.

### 3.3 Quién lo controla (decidido el principio; el mecanismo es propuesta)

- El bono gasta plata del dueño, así que **solo existe si el dueño lo dice o lo confirma**. Un miembro puede proponerlo hablando, como lo haría una persona, pero queda pendiente hasta que el dueño lo acepta.
- El dueño lo puede **cambiar, pausar o cancelar** cuando quiera, y también dar uno puntual sin período.
- Se paga con el mismo evento que los sueldos: sale de la caja de la empresa a la cuenta de la persona. Ya existe el libro de saldos (`packages/organizaciones/src/libro.ts`) y todo movimiento tiene dos puntas, así que se conserva la plata (principio 6).
- Por consistencia con los sueldos, la persona paga su 10 % al gobierno y la empresa paga exactamente el bono (propuesta; hay que confirmar si un bono se trata como sueldo).

### 3.4 Qué ve el miembro (propuesta)

En su estado de cada despertar, junto a la empresa, aparece una sección **"acuerdos conmigo"**: el bono vigente, su base y cuánto lleva ganado en el período, calculado por el motor. Es un dato para decidir (principio 4), no una instrucción: un ambicioso se mueve por él, uno despreocupado lo ignora, y un desconfiado lo mira antes de creerlo. El costo es de unos 100 a 150 tokens más por despertar, cerca de USD 0,00004.

### 3.5 Qué hace con el bono (propuesta)

Lo decide la persona. La plata queda en su cuenta personal; no se inventa una regla de qué hace con ella.

## 4. Lo que no se hace

- Ninguna regla fija tipo "si la ganancia sube, el miembro rinde más".
- Ningún bono automático que el dueño no haya dicho.
- Ninguna alerta de inactividad.
- Ningún tratamiento especial para un puesto: sirve igual para el asistente, el gerente, el piloto o cualquier miembro de otro rubro.

## 5. Cómo se prueba (propuesta)

- Tests de motor: la ganancia del período sale de los movimientos y cierra con el libro; el bono no se paga sin acuerdo vigente; cancelar corta el pago.
- Simulación de punta a punta: sumar un acuerdo de bono y verificar que la plata se conserva.
- **Matriz de rasgos** con el prompt real (ver abajo): ambicioso, nada proactivo y desconfiado, con y sin bono, mirando qué hacen. Se observa; no se exige un resultado, porque depende del miembro.

## 6. Orden de construcción (propuesta)

1. Interés de crecer en la ficha, sin bono: medir con la matriz si cambia lo que hacen.
2. Cálculo de la ganancia del período en el motor, con su test.
3. El acuerdo de bono, su pago con los sueldos y la sección "acuerdos conmigo".
4. La forma en que el dueño lo da y lo controla en la PWA.

## 7. Preguntas abiertas para Isidoro

1. ¿Los intereses de los préstamos restan de la ganancia? ¿Y el capital devuelto? (propuesta: intereses sí, capital no).
2. ¿El bono paga el 10 % de impuesto como un sueldo?
3. ¿Cuál es el período por defecto, el mismo mes de los sueldos?
4. ¿El dueño lo da hablando con el miembro, desde un control en la pantalla del miembro, o ambos?
5. ¿Hay un tope del bono (por ejemplo, un porcentaje de la ganancia), o lo decide el dueño sin límite?
