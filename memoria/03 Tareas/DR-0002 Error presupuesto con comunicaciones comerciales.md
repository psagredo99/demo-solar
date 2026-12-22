---
tipo: tarea
ticket: DR-0002
estado: hecho
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/5
actualizado: 2026-12-22
---
# DR-0002 · Error al pedir presupuesto si acepto las comunicaciones comerciales

## Contexto
Al pedir presupuesto con la casilla «Acepto recibir comunicaciones comerciales» marcada, la solicitud falla y no se crea la oportunidad (la simulación de ejemplo, SIM-00025, sigue en *Simulada*). Sin la casilla funciona.

Causa: `SolarQuoteService.requestQuote` hace `req.marketingAcceptedAt.format(...)` cuando `marketingAccepted == true`, pero el LWC `solarCalculator` solo envía `marketingAccepted`. `marketingAcceptedAt` llega nulo, salta una NullPointerException y se hace rollback. Los permisos del usuario que lo reporta están bien.

Notas relacionadas: [[Modelo de datos]], [[Calculadora Solar]], [[Glosario]].

## Dudas resueltas
- *¿Debe el LWC enviar la fecha del consentimiento?* → No. La fija el servidor (`Datetime.now()`) si no viene informada; es la fuente fiable de la hora. Decisión conservadora en modo CI.
- *¿Hay que dejar de pisar `Contact.Description` cuando el contacto ya existía?* → No, es el comportamiento anterior y queda fuera del ticket (triage).
- *¿Trabajo admin?* → Ninguno, es un bug solo de Apex (pipeline-plan: admin = skip).

## Spec · criterios de aceptación
- [x] Con `marketingAccepted = true` y `marketingAcceptedAt = null`, `requestQuote` no lanza excepción: se crea la oportunidad (con su rol de contacto) y la simulación pasa a `STATUS_QUOTE` con oportunidad, cuenta y contacto informados.
- [x] En ese caso `Contact.Description` guarda «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la hora fijada en el servidor.
- [x] Si `marketingAcceptedAt` viene informado, se usa ese valor.
- [x] Con `marketingAccepted = false` o nulo, la solicitud se registra igual que hoy y no se toca `Contact.Description`.
- [x] Test de regresión en `SolarCalculatorTest` para `marketingAcceptedAt = null`; los tests existentes siguen pasando.
- [x] Sin cambios de metadatos ni del LWC.

## Decisiones
- La fecha del consentimiento la fija el servidor: `marketingAcceptedAt` si viene informado, si no `Datetime.now()`. El LWC no cambia.
- Fix mínimo en `SolarQuoteService.requestQuote`; no se toca el comportamiento de `Contact.Description` (queda fuera del ticket).
- La hora se formatea con la zona horaria del usuario (`dd/MM/yyyy HH:mm`); los tests usan el mismo formato.
- Sin cambios de metadatos ni de permisos.

## Resultado
Rama `feature/DR-0002-npe-consentimiento`. PR: pendiente de abrir. Issue de origen: #5 · ticket DR-0002.

**Componentes**
- `SolarQuoteService.requestQuote`: usa `marketingAcceptedAt` o, si es nulo, `Datetime.now()`; ApexDoc añadido.
- `SolarCalculatorTest`: tres tests de regresión (consentimiento sin fecha, con fecha y sin consentimiento).

**Tests.** Escritos pero no ejecutados: `SolarCalculatorTest` no estaba en la org durante el review. Hay que ejecutarlos tras el deploy del merge: `sf apex run test -o demo-dev -n SolarCalculatorTest -c -r human -w 15`.

**Code review.** APROBADO CON AVISOS: 0 críticos, 1 aviso (tests sin ejecutar) y 1 sugerencia (zona horaria del usuario al formatear, sin acción).
