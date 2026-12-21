### DR-0001 · Error al pedir presupuesto si acepto las comunicaciones comerciales

`dev` · comercial (funcional.demobv@agentforce.com) · 2026-12-21 · `cc0f510` · **PASS**

Despliegue de la PR (`SolarQuoteService`, `SolarCalculatorTest`): Succeeded.

**1. Con comunicaciones comerciales marcadas, el envío no falla** · UI · ✅

![Solicitud registrada con comerciales](comercial-solicitud-con-comerciales-registrada.png)

**2. La simulación queda en «Presupuesto solicitado» con oportunidad, cuenta y contacto** · API · ✅

**3. El contacto guarda «Consentimiento comercial aceptado el 21/12/2026 16:51 (Calculadora Solar)»** · API · ✅ (hora del servidor, zona Madrid)

**4. Sin marcar comerciales la solicitud se registra igual y el contacto no lleva consentimiento** · UI + API · ✅

![Solicitud registrada sin comerciales](comercial-solicitud-sin-comerciales-registrada.png)

**5. Si la petición trae `marketingAcceptedAt`, se respeta** · 👤 Sin vía UI (el LWC no la envía). Lo cubre el test Apex `marketingConsentKeepsProvidedDate`, no ejecutado aquí.

Datos de prueba (PRUEBA-, @pruebas.example.com) borrados al terminar. Alias `demo-dev` restaurado.
