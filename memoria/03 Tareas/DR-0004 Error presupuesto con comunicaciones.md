---
tipo: tarea
ticket: DR-0004
estado: en curso
frente: "[[Calculadora Solar]]"
issue: https://github.com/psagredo99/demo-solar/issues/9
actualizado: 2026-12-22
---
# DR-0004 · Error al pedir presupuesto si acepto las comunicaciones comerciales

## Contexto
Al pedir presupuesto con «Acepto recibir comunicaciones comerciales» marcado, la solicitud falla y no se crea la
oportunidad (SIM-00002 sigue sin oportunidad). `SolarQuoteService.requestQuote`, en la rama
`marketingAccepted == true`, hace `req.marketingAcceptedAt.format(...)`, pero ningún llamador (LWC `solarCalculator`,
`SolarCalculatorController`, `SolarCalculatorTest`) informa `marketingAcceptedAt` → NullPointerException.
Sin la casilla funciona. Notas relacionadas: [[Calculadora Solar]], [[Modelo de datos]].

## Dudas resueltas
- *¿Con o sin comunicaciones la solicitud debe registrarse igual?* → Sí (frente Calculadora Solar, decisión 2026-12-21).
- *¿Qué instante se guarda como consentimiento?* → El del servidor (`Datetime.now()`) al registrar la solicitud; si el
  cliente lo envía informado, se respeta. Opción conservadora en modo CI: no depende del cliente y no cambia el LWC.
- *¿Dónde se guarda el consentimiento?* → Queda como está: `Contact.Description`. Fuera del alcance de este bug.

## Spec · criterios de aceptación
Cambio solo en Apex (`SolarQuoteService`) y test de regresión. Sin trabajo admin.
- [ ] Pedir presupuesto con la casilla marcada y sin `marketingAcceptedAt` no lanza error y crea la oportunidad.
- [ ] Con la casilla marcada, `Contact.Description` incluye «Consentimiento comercial aceptado el dd/MM/yyyy HH:mm
      (Calculadora Solar)» con la hora del servidor (o la recibida, si viene informada).
- [ ] Sin la casilla, el comportamiento no cambia (oportunidad creada, sin texto de consentimiento).
- [ ] Test de regresión en `SolarCalculatorTest` con `Assert.*` para ambos casos; la suite pasa.

## Decisiones
- 

## Resultado
Rama `feature/DR-0004-error-consentimiento`.
