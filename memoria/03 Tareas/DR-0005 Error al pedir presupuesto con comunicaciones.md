---
tipo: tarea
ticket: DR-0005
estado: en curso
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
- [ ] Una solicitud con `marketingAccepted = true` y sin `marketingAcceptedAt` no lanza excepción: la simulación queda con presupuesto solicitado y `Oportunidad__c` informada.
- [ ] El contacto guarda en `Description` «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la fecha y hora del servidor.
- [ ] Si `marketingAcceptedAt` llega informado, se usa ese valor.
- [ ] Con `marketingAccepted = false` no cambia nada.
- [ ] Test de regresión en `SolarCalculatorTest` (con `Assert.*`) para el caso sin fecha; la clase de test pasa completa.

## Decisiones
- 

## Resultado

