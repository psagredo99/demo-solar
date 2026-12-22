---
tipo: tarea
ticket: DR-0003
estado: hecho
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
- [x] Con `marketingAccepted = true` y sin `marketingAcceptedAt`, `requestQuote` no falla y crea la oportunidad y su `OpportunityContactRole`.
- [x] `Contact.Description` = «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la fecha y hora del servidor.
- [x] Un `marketingAcceptedAt` enviado por el cliente se ignora.
- [x] Con `marketingAccepted = false` el comportamiento no cambia.
- [x] Se mantienen `with sharing`, `WITH USER_MODE` y DML en `AccessLevel.USER_MODE`.
- [ ] Test de regresión en `SolarCalculatorTest` con `Assert.*` que cubre el caso y pasa con el resto. *(Test escrito; pendiente de ejecutar en el deploy.)*

Trabajo: solo Apex (`SolarQuoteService`, `SolarCalculatorTest`). Sin trabajo de admin ni cambios en el LWC.

## Decisiones
- 2026-12-22 · La fecha del consentimiento la fija el servidor (`Datetime.now()`), no el cliente.
- 2026-12-22 · `marketingAcceptedAt` se conserva en `QuoteRequest` por compatibilidad con el JSON del LWC, pero se ignora (campo muerto; retirarlo en otro ticket).
- 2026-12-22 · No se toca el LWC ni el controlador.

## Resultado
Rama `feature/DR-0003-consentimiento-presupuesto`. Issue de origen: #6 (https://github.com/psagredo99/demo-solar/issues/6). Ticket `DR-0003`.

Componentes:
- `SolarQuoteService.requestQuote`: usa `Datetime.now().format('dd/MM/yyyy HH:mm')` en vez de `req.marketingAcceptedAt`; desaparece el null. Se mantienen `with sharing`, DML en `USER_MODE` y el savepoint.
- `SolarQuoteService.QuoteRequest.marketingAcceptedAt`: se conserva, se ignora.
- `SolarCalculatorTest`: `requestQuoteWithMarketingAndNoClientDateStampsServerDate` (con casilla y sin fecha: crea oportunidad, enlaza la simulación y escribe `Contact.Description`) y `requestQuoteWithoutMarketingLeavesContactDescriptionUntouched` (sin casilla, sin regresión).
- Sin cambios en LWC, controlador, metadata ni permisos.

Review: **APROBADO CON AVISOS** (0 críticos, 2 avisos, 1 sugerencia).

Pendientes:
- Ningún test envía una fecha de cliente (`marketingAcceptedAt` siempre `null`), así que «se ignora la fecha del cliente» no está probado. Añadir un test con `Datetime.newInstance(2000,1,1)` y comprobar que la descripción no contiene `01/01/2000`.
- El formato `dd/MM/yyyy HH:mm` no se comprueba (solo `startsWith` y `endsWith`). Usar regex o tolerar el cambio de minuto.
- Sugerencia: retirar `marketingAcceptedAt` de `QuoteRequest` en otro ticket.

Tests: **no se ejecutaron** en el pipeline; se ejecutan en el deploy (`ayentic-deploy`, informativos). Sin desplegar en esta fase.

Identificador: el título del issue #6 dice DR-0002, pero el `Dev_Request__c` real es DR-0003. DR-0002 corresponde al issue #5 (mismo resumen, PR Open): posible duplicado, a revisar por una persona.
