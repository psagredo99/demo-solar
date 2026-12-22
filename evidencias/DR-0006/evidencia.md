### DR-0006 · Error al pedir presupuesto con comunicaciones comerciales

`dev` · comercial (funcional.demobv@agentforce.com) · 2026-12-22 · `f472bc5` · **PASS** (+ 1 manual)

Despliegue de la PR (SolarQuoteService y SolarCalculatorTest): Succeeded.

**1. Con la casilla marcada la solicitud se registra** · UI · ✅

![Casilla de comunicaciones comerciales marcada antes de enviar](comercial-A-entrada-casilla-marcada.png)

![Solicitud registrada, sin error](comercial-A-resultado-solicitud-registrada.png)

**2. El contacto guarda el consentimiento con la hora del servidor** · UI + API · ✅
«Consentimiento comercial aceptado el 22/12/2026 16:28 (Calculadora Solar)».

![Descripción del contacto](comercial-A-ficha-contacto-descripcion.png)

**3. Sin la casilla no cambia el comportamiento** · UI + API · ✅
Oportunidad creada y Contact.Description vacío.

![Entrada sin casilla](comercial-B-entrada-sin-casilla.png)

![Solicitud registrada sin casilla](comercial-B-resultado-solicitud-registrada.png)

**4. La oportunidad indica «Acepta comunicaciones comerciales: Sí/No»** · UI + API · ✅
Caso con casilla: Sí; sin casilla: No (por API).

![Descripción de la oportunidad](comercial-A-ficha-oportunidad-descripcion.png)

**5. Test de regresión en SolarCalculatorTest** · 👤 manual
No es de UI y no se ejecutó en CI; se ejecuta en el deploy tras el merge (informativo). Revisar el diff.

Datos de prueba (SIM-00068/69, oportunidades, contactos y cuentas PRUEBA-DR6) borrados.
