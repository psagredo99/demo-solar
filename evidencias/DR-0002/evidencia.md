### DR-0002 · Error al pedir presupuesto si acepto las comunicaciones comerciales

`dev` · comercial · 2026-12-22 · `feature/DR-0002-npe-consentimiento@99d646b` · **PASS**

Despliegue de la PR: correcto. Caso con casilla marcada probado en el navegador; las comprobaciones de datos, por API como el usuario modelo. Datos PRUEBA- borrados al terminar.

**1. Presupuesto con «Acepto recibir comunicaciones comerciales» se registra sin error** · UI · ✅

«¡Solicitud registrada! Un asesor se pondrá en contacto contigo.» y botón «Ver oportunidad».

![Resultado del cálculo](resultado-calculo.png)

![Solicitud registrada](solicitud-registrada.png)

**2. Contacto, oportunidad y simulación** · API · ✅

`Contact.Description` = «Consentimiento comercial aceptado el 22/12/2026 09:01 (Calculadora Solar)» (hora del servidor, actual). Oportunidad en `Prospecting`/`Web` con rol de contacto; simulación en «Presupuesto solicitado» con oportunidad, cuenta y contacto.

![Oportunidad creada](oportunidad.png)

**3. Consentimiento en la oportunidad** · API · ✅ — «Acepta comunicaciones comerciales: Sí».

**4. Sin la casilla, igual que antes** · UI + API · ✅ — solicitud registrada, `Contact.Description` sin tocar, oportunidad con «No».

![Modal sin comerciales](modal-sin-comerciales.png)

![Solicitud sin comerciales registrada](solicitud-sin-comerciales.png)

**5. Tests de regresión** · API · ✅ — `SolarCalculatorTest`: 22 de 22 pasan (100 %).

**6. Sin cambios de metadatos ni LWC** · ✅ — el diff solo toca `SolarQuoteService`, `SolarCalculatorTest` y memoria.

Nota: no hay captura del modal con la casilla marcada (el tramo `ui.recorrido.presupuesto` lo rellena y envía de una vez); el resultado se demuestra con el mensaje de éxito y los datos por API.
