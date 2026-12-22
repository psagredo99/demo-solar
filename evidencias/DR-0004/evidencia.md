### DR-0004 · Error al pedir presupuesto si acepto las comunicaciones comerciales

`dev` (demo-dev) · comercial (funcional.demobv@agentforce.com) · 2026-12-22 · `d07a667` · **PASS**

Despliegue de la PR: correcto (SolarQuoteService, SolarCalculatorTest). Datos de prueba PRUEBA-DR4 borrados al terminar.

**1. Con la casilla de comunicaciones marcada, la solicitud se registra y se crea la oportunidad** · UI + API · ✅

Entrada que provocaba el defecto (casilla marcada):

![Casilla marcada antes de enviar](comercial-caso1-entrada-casilla-marcada.png)

Resultado: «¡Solicitud registrada!», sin error:

![Solicitud registrada](comercial-caso1-resultado-solicitud-registrada.png)

Oportunidad creada (Prospecting, origen Web, «Acepta comunicaciones comerciales: Sí»):

![Ficha de la oportunidad](comercial-caso1-ficha-oportunidad.png)

**2. Contact.Description incluye el consentimiento con fecha y hora** · UI + API · ✅

«Consentimiento comercial aceptado el 22/12/2026 09:38 (Calculadora Solar)»:

![Ficha del contacto](comercial-caso2-ficha-contacto-consentimiento.png)

**3. Sin la casilla, el comportamiento no cambia** · UI + API · ✅

![Casilla sin marcar](comercial-caso3-entrada-casilla-sin-marcar.png)

![Solicitud registrada sin comunicaciones](comercial-caso3-resultado-solicitud-registrada.png)

Oportunidad creada (Acepta comunicaciones comerciales: No) y Contact.Description vacío (comprobado por API).
