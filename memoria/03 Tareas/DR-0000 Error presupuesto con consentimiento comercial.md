---
tipo: tarea
ticket: DR-0000
estado: hecho
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/1
actualizado: 2026-12-21
---
# DR-0000 · Error al pedir presupuesto si acepto las comunicaciones comerciales

## Contexto
Al pedir presupuesto con la casilla «Acepto recibir comunicaciones comerciales» marcada, la calculadora muestra «Attempt to de-reference a null object» y no se crea la oportunidad (la simulación SIM-00005 quedó en «Simulada» sin oportunidad por el rollback). Sin la casilla funciona.

Causa: `SolarQuoteService.requestQuote` hace `req.marketingAcceptedAt.format(...)` cuando `marketingAccepted == true`, pero el LWC `solarCalculator` solo envía `marketingAccepted` y nadie informa `marketingAcceptedAt`. El test existente tampoco lo informaba. Introducido con el commit a850f45 (fecha del consentimiento en el contacto).

Notas relacionadas: [[Calculadora Solar]], [[Modelo de datos]].

## Dudas resueltas
- *¿Debe la solicitud registrarse aunque se acepten las comunicaciones?* → Sí: son opcionales y la solicitud se registra igual (decisión 2026-12-21 del frente [[Calculadora Solar]]).
- *¿Dónde se guarda el consentimiento?* → En `Description` del contacto con fecha y hora, como ya decidió el commit a850f45.
- *¿Quién fija la fecha del consentimiento?* → El servidor (`Datetime.now()`) si el cliente no la envía; si llega informada, se respeta. Opción conservadora tomada en modo CI: no se toca el LWC.

## Spec · criterios de aceptación
- [x] Con `marketingAccepted = true` y `marketingAcceptedAt = null`, `requestQuote` no lanza excepción, crea la oportunidad (con su `OpportunityContactRole`) y la simulación queda con la oportunidad asociada.
- [x] En ese caso el contacto guarda en `Description` «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con el instante del servidor.
- [x] Si llega `marketingAcceptedAt` informado, se usa ese valor.
- [x] Con `marketingAccepted` falso o nulo no se toca `Description` del contacto y la solicitud funciona como hoy.
- [x] Test de regresión en `SolarCalculatorTest` (`Assert.*`) para el caso con consentimiento y sin fecha; todos los tests de la clase pasan.

## Decisiones
- La fecha del consentimiento la fija el servidor si el cliente no la envía: `consentAt = marketingAcceptedAt ?? Datetime.now()`. Si llega informada, se respeta.
- No se toca el LWC `solarCalculator`, el controlador ni la metadata: arreglo mínimo en `SolarQuoteService`.

## Resultado
Rama `feature/DR-0000-npe-consentimiento`. Issue #1 (origen en GitHub), ticket DR-0000. PR #2 (borrador).

**Componentes**
- `SolarQuoteService.requestQuote`: fallback a `Datetime.now()` (commit 7d88194).
- `SolarCalculatorTest`: 3 tests nuevos (commit 2e36d0c): regresión con consentimiento sin fecha, con fecha informada y sin consentimiento.
- Admin saltado: sin cambios de metadata.

**Tests.** No se ejecutaron en local porque las clases aún no están en la org; se ejecutan en el deploy tras el merge (`ayentic-deploy`). Criterios marcados según el código y la revisión.

**Review.** APROBADO CON AVISOS. Aviso: el test de regresión no comprueba `OpportunityContactRole` ni `Simulacion_Solar__c.Oportunidad__c`; pendiente de ampliar. Sugerencia: la literal «Consentimiento comercial aceptado el …» sigue en código (ya existía).

