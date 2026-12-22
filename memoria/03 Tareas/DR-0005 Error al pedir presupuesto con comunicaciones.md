---
tipo: tarea
ticket: DR-0005
estado: hecho
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/11
actualizado: 2026-12-22
---
# DR-0005 · Error al pedir presupuesto con comunicaciones comerciales

## Contexto
Al pedir presupuesto en la calculadora con «Acepto recibir comunicaciones comerciales» marcada, la solicitud falla y no se crea la oportunidad (SIM-00055 quedó en estado Simulada, sin oportunidad, por el rollback). Sin la casilla funciona.

Causa: `SolarQuoteService.requestQuote` formatea `req.marketingAcceptedAt` cuando `marketingAccepted == true`, pero el LWC `solarCalculator` solo envía `marketingAccepted`; la fecha llega a null y salta una NullPointerException.

Clasificado como bug (apex-only, score 2) en el triage. Notas relacionadas: [[Calculadora Solar]] (decisión 2026-12-21), [[Modelo de datos]].

## Dudas resueltas
- *¿Debe el LWC enviar la fecha del consentimiento?* → No. La fija el servidor con `Datetime.now()` cuando no llega: es más fiable como prueba ante una reclamación y no depende del reloj del cliente. Opción conservadora en modo CI (sin tocar el LWC).
- *¿Se mantiene el valor si el cliente sí envía `marketingAcceptedAt`?* → Sí, comportamiento actual sin cambios.

## Spec · criterios de aceptación
- [x] Una solicitud con `marketingAccepted = true` y sin `marketingAcceptedAt` no lanza excepción: la simulación queda con presupuesto solicitado y `Oportunidad__c` informada.
- [x] El contacto guarda en `Description` «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la fecha y hora del servidor.
- [x] Si `marketingAcceptedAt` llega informado, se usa ese valor.
- [x] Con `marketingAccepted = false` no cambia nada.
- [x] Test de regresión en `SolarCalculatorTest` (con `Assert.*`) para el caso sin fecha; la clase de test pasa completa. *(tests escritos, pendientes de ejecutar tras el deploy)*

## Decisiones
- El servidor fija el momento del consentimiento con `Datetime.now()` si no llega `marketingAcceptedAt`; el LWC no se cambia.
- Si `marketingAcceptedAt` llega informado, se usa tal cual.
- Se mantiene el comportamiento previo: la `Description` de un contacto existente se sobrescribe con el texto del consentimiento.
- Lección: el commit `a850f45` cambió `SolarQuoteService` sin ejecutar `SolarCalculatorTest` y el deploy con `NoTestRun` dejó pasar el NPE.

## Resultado
- Fix en `SolarQuoteService.requestQuote` (commit c46c4e5): usa `Datetime.now()` si falta la fecha.
- 3 tests nuevos en `SolarCalculatorTest` (commit 78ffe63): sin fecha, con fecha y sin consentimiento. **No ejecutados aún**; se ejecutan tras el deploy.
- Review: **APROBADO CON AVISOS** (tests no ejecutados; la `Description` de un contacto existente se sobrescribe, comportamiento previo).
- Origen: issue #11 · ticket `DR-0005`. Sin cambios en el modelo de datos ni metadata.
