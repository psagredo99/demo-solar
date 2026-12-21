### DR-0000 · Error al pedir presupuesto con comunicaciones comerciales

`dev` · comercial (funcional.demobv@agentforce.com) · 2026-12-21 · `4e90cb2` · **PASS**

Despliegue de la PR: correcto.

**1. Solicitud con comunicaciones marcadas se registra sin error** · UI · ✅

![Solicitud registrada con comunicaciones](comercial-solicitud-registrada-con-comunicaciones.png)

**2. Oportunidad con rol de contacto y simulación enlazada** · API · ✅

**3. Contacto guarda «Consentimiento comercial aceptado el 21/12/2026 14:18 (Calculadora Solar)»** · API · ✅

**4. Sin comunicaciones, la solicitud funciona y Description no se toca** · UI + API · ✅

![Solicitud registrada sin comunicaciones](comercial-solicitud-registrada-sin-comunicaciones.png)

**5. Fecha informada respetada y test de regresión** · 👤 Manual: revisar tests Apex de `SolarCalculatorTest` (no se ejecutaron en la org).
