---
tipo: tarea
ticket: DR-0003
estado: en curso
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/6
actualizado: 2026-12-22
---
# DR-0003 · Error al pedir presupuesto con comunicaciones comerciales

## Contexto
Al pedir presupuesto con la casilla «Acepto recibir comunicaciones comerciales» marcada, la solicitud falla («Attempt to de-reference a null object») y no se crea la oportunidad (SIM-00025 sigue Simulada y sin oportunidad). Sin la casilla funciona.

Causa: `SolarQuoteService.requestQuote` formatea `req.marketingAcceptedAt`, pero el LWC `solarCalculator` solo envía `marketingAccepted`; la fecha llega nula. El test existente tampoco la informa.

Según el frente (decisión 2026-12-21), las comunicaciones comerciales son opcionales y, si se aceptan, el contacto guarda fecha y hora del consentimiento. Notas relacionadas: [[Calculadora Solar]], [[Modelo de datos]].

Identificador: el título del issue #6 dice DR-0002, pero en `demo-dev` el `Dev_Request__c` con `GitHub_Issue_Number__c = 6` es **DR-0003** (DR-0002 corresponde al issue #5, mismo resumen, en estado PR Open; posible duplicado). Esta nota usa DR-0003.

## Dudas resueltas
- *¿De dónde sale la fecha del consentimiento?* → Del servidor (`Datetime.now()`): una fecha enviada por el cliente no es fiable como prueba. Opción por defecto en modo CI, coherente con la decisión del frente.
- *¿Hay que tocar el LWC?* → No; con la fecha en servidor no hace falta enviarla.
- *¿Permisos o datos?* → No: el usuario tiene el PS `Calculadora_Solar` y acceso a oportunidades (triage).

## Spec · criterios de aceptación
- [ ] Con `marketingAccepted = true` y sin `marketingAcceptedAt`, `requestQuote` no falla y crea la oportunidad y su `OpportunityContactRole`.
- [ ] `Contact.Description` = «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la fecha y hora del servidor.
- [ ] Un `marketingAcceptedAt` enviado por el cliente se ignora.
- [ ] Con `marketingAccepted = false` el comportamiento no cambia.
- [ ] Se mantienen `with sharing`, `WITH USER_MODE` y DML en `AccessLevel.USER_MODE`.
- [ ] Test de regresión en `SolarCalculatorTest` con `Assert.*` que cubre el caso y pasa con el resto.

Trabajo: solo Apex (`SolarQuoteService`, `SolarCalculatorTest`). Sin trabajo de admin ni cambios en el LWC.

## Decisiones
- 2026-12-22 · La fecha del consentimiento la fija el servidor (`Datetime.now()`), no el cliente.

## Resultado
Rama `feature/DR-0003-consentimiento-presupuesto`. Pendiente de implementación, review y PR.
