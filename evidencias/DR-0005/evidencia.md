### DR-0005 · Error al pedir presupuesto con comunicaciones comerciales

`dev` · comercial (funcional.demobv@agentforce.com) · 2026-12-22 · `feature/DR-0005-npe-consentimiento@c19eef7` · **PASS**

Despliegue de la PR: correcto. Prueba con sonnet (ui-tester). Datos de prueba `PRUEBA-` borrados al terminar.

**1. Con la casilla de comunicaciones marcada (sin fecha desde el LWC) la solicitud se registra** · UI · ✅

Entrada antes de enviar:

![Casilla marcada antes de enviar](comercial-c1-casilla-marcada-antes-de-enviar.png)

Resultado: «¡Solicitud registrada!», con la oportunidad enlazada a la simulación (SIM-00060).

![Solicitud registrada](comercial-c1-resultado-solicitud-registrada.png)

![Oportunidad con consentimiento Sí](comercial-c1-ficha-oportunidad.png)

**2. El contacto guarda el consentimiento con fecha y hora del servidor** · UI + API · ✅

Contact.Description = «Consentimiento comercial aceptado el 22/12/2026 13:05 (Calculadora Solar)».

![Ficha del contacto](comercial-c2-ficha-contacto-consentimiento.png)

**3. Si `marketingAcceptedAt` llega informado se usa ese valor** · test Apex · ✅ (`quoteWithMarketingAndDateKeepsThatDate`; el LWC no envía la fecha)

**4. Sin la casilla no cambia nada** · UI · ✅

![Casilla sin marcar](comercial-c4-casilla-sin-marcar-antes-de-enviar.png)

![Solicitud registrada sin casilla](comercial-c4-resultado-solicitud-registrada.png)

Opportunity.Description termina en «Acepta comunicaciones comerciales: No»; Contact.Description vacío.

**5. Test de regresión** · API · ✅ `SolarCalculatorTest`: 22 de 22 pasan.
