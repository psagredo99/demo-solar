---
tipo: tarea
ticket: DR-0006
estado: en curso
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/13
actualizado: 2026-12-22
---
# DR-0006 · Error al pedir presupuesto con comunicaciones comerciales

## Contexto
Al pedir presupuesto con la casilla «Acepto recibir comunicaciones comerciales» marcada, la solicitud falla y no se crea la oportunidad (SIM-00067 sigue en Simulada). `SolarQuoteService.requestQuote` formatea `req.marketingAcceptedAt`, pero el LWC `solarCalculator` nunca envía ese dato: referencia nula y rollback. Sin la casilla funciona.

Notas relacionadas: [[Calculadora Solar]] (decisión 2026-12-21 sobre comunicaciones comerciales opcionales), [[Modelo de datos]].

## Dudas resueltas
- *¿De dónde sale la fecha del consentimiento?* → Del servidor (`Datetime.now()`) en el momento de la solicitud. Decisión por defecto en CI: el valor del cliente no es fiable como prueba y hoy ni se envía.
- *¿Hay que cambiar el LWC?* → No. El arreglo va en el service.
- *¿Permisos o datos?* → No: triage confirma acceso correcto a la calculadora (fuentes del pre-análisis del issue).

## Spec · criterios de aceptación
- [ ] Con la casilla marcada y sin fecha del cliente, `requestQuote` no falla, crea la oportunidad y la simulación pasa a solicitada.
- [ ] El contacto guarda «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm (Calculadora Solar)» con la hora del servidor.
- [ ] Sin la casilla, el comportamiento no cambia (oportunidad creada, sin texto de consentimiento en el contacto).
- [ ] La descripción de la oportunidad sigue indicando «Acepta comunicaciones comerciales: Sí/No».
- [ ] Test de regresión en `SolarCalculatorTest` para el caso del issue; los tests existentes de `requestQuote` siguen pasando.

## Decisiones
- 2026-12-22 · La fecha del consentimiento se fija siempre en servidor; `marketingAcceptedAt` se conserva en `QuoteRequest` solo por compatibilidad.

## Resultado
Rama `feature/DR-0006-fecha-consentimiento`. Pendiente de implementación, tests y review.
