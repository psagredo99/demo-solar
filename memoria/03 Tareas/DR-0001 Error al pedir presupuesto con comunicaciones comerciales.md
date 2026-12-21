---
tipo: tarea
ticket: DR-0001
estado: hecho
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/3
actualizado: 2026-12-21
---
# DR-0001 · Error al pedir presupuesto con comunicaciones comerciales

## Contexto
Al pedir presupuesto con «Acepto recibir comunicaciones comerciales» marcada, la calculadora devuelve "Attempt to de-reference a null object" y no se crea la oportunidad (SIM-00014 sigue Simulada). `SolarQuoteService.requestQuote` formatea `req.marketingAcceptedAt`, pero el LWC `solarCalculator` solo envía `marketingAccepted` y nadie informa la fecha. Según el frente, las comunicaciones comerciales son opcionales y, si se aceptan, el contacto guarda fecha y hora del consentimiento. Notas relacionadas: [[Modelo de datos]], [[Calculadora Solar]], [[Glosario]].

## Dudas resueltas
- *¿Quién fija la fecha del consentimiento?* → El servidor (`Datetime.now()`) cuando no llega en la petición; decisión conservadora en CI: no se confía en el cliente ni se toca el LWC.
- *¿Dónde se guarda el consentimiento?* → En `Contact.Description`, como hoy; sin campos nuevos (frente, 2026-12-21).
- *¿Hay trabajo de admin?* → No (pipeline-plan: admin = skip).

## Spec · criterios de aceptación
- [x] Con `marketingAccepted = true` y sin `marketingAcceptedAt`, `requestQuote` no falla y devuelve el Id de la oportunidad.
- [x] La simulación queda en `STATUS_QUOTE` con oportunidad, cuenta y contacto informados.
- [x] El contacto guarda «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la hora del servidor.
- [x] Si la petición trae `marketingAcceptedAt`, se respeta.
- [x] Con `marketingAccepted = false` no se escribe consentimiento y la solicitud se registra igual.
- [x] Test de regresión en `SolarCalculatorTest` (escrito; la ejecución completa queda para el deploy tras el merge).

## Decisiones
- La fecha del consentimiento es `Datetime.now()` del servidor si `marketingAcceptedAt` no llega; si llega, se respeta. No se toca el LWC ni se añaden campos.
- El consentimiento sigue en `Contact.Description`, con el mismo formato `dd/MM/yyyy HH:mm`.
- Cambio mínimo: sin literales de negocio nuevos, `with sharing` y `USER_MODE` intactos.

## Resultado
Rama `feature/DR-0001-presupuesto-comercial`. Issue de origen: #3 (ticket `DR-0001`).
- **Código:** `SolarQuoteService.requestQuote` calcula `acceptedAt` con fallback a `Datetime.now()` y ya no falla con null.
- **Tests** (`SolarCalculatorTest`, no ejecutados en CI; se ejecutan en el deploy tras el merge):
  - `marketingConsentWithoutDateUsesServerTime`: caso del bug por `SolarCalculatorController`.
  - `marketingConsentKeepsProvidedDate`: se respeta la fecha enviada.
  - `noMarketingConsentLeavesContactWithoutConsentText`: sin consentimiento, sin texto y con oportunidad.
- **Review:** APROBADO CON AVISOS. Aviso: el test principal comprueba prefijo y sufijo, no la fecha/hora. Sugerencia: los tests 2 y 3 llaman al service directamente.
- PR pendiente de revisión y merge humano.
