---
tipo: tarea
ticket: DR-0001
estado: en curso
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
- [ ] Con `marketingAccepted = true` y sin `marketingAcceptedAt`, `requestQuote` no falla y devuelve el Id de la oportunidad.
- [ ] La simulación queda en `STATUS_QUOTE` con oportunidad, cuenta y contacto informados.
- [ ] El contacto guarda «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la hora del servidor.
- [ ] Si la petición trae `marketingAcceptedAt`, se respeta.
- [ ] Con `marketingAccepted = false` no se escribe consentimiento y la solicitud se registra igual.
- [ ] Test de regresión en `SolarCalculatorTest` y los tests existentes en verde.

## Decisiones
- <pendiente de implementación>

## Resultado
Rama `feature/DR-0001-presupuesto-comercial`. <componentes, tests, veredicto del review y PR pendientes>
