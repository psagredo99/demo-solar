### DR-0004 · Error al pedir presupuesto si acepto las comunicaciones comerciales

`dev` · comercial (funcional.demobv@agentforce.com) · 2026-12-22 · `c90c382` · **PASS**

Despliegue de la PR (SolarQuoteService y SolarCalculatorTest): Succeeded. Nota: los tests Apex no se han ejecutado en esta validación.

**1. Con la casilla marcada la solicitud se registra, sin error** · UI · ✅

![Solicitud registrada con comunicaciones comerciales](comercial-solicitud-con-comerciales.png)

**2. El consentimiento se guarda en el contacto con la hora del servidor** · API · ✅
Contact `003fj0000219QePAAU`: «Consentimiento comercial aceptado el 22/12/2026 09:26 (Calculadora Solar)». Oportunidad `006fj00000ScxoXAAR` creada, con «Acepta comunicaciones comerciales: Sí».

**3. Sin la casilla no cambia el comportamiento** · UI + API · ✅

![Solicitud registrada sin comunicaciones comerciales](comercial-solicitud-sin-comerciales.png)

Contact `003fj0000219QjFAAU` sin texto de consentimiento; oportunidad con «Acepta comunicaciones comerciales: No».

Datos de prueba (SIM-00028 y SIM-00029, cuentas, contactos y oportunidades PRUEBA-DR0004) borrados. SIM-00002 no se tocó. Un borrado de contacto devolvió código 1, pero se comprobó después que ya no existe.
