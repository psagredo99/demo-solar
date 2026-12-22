---
tipo: frente
area: Calculadora Solar
estado: activo
actualizado: 2026-12-22
---
# Frente · Calculadora Solar

## Estado
- CS-01 Calculadora en 4 pasos, resultado y solicitud de presupuesto — **hecho**
- DR-0002 Error al pedir presupuesto con comunicaciones comerciales — **hecho**

## Decisiones
- **2026-12-21** · Los parámetros de negocio (paneles, precios, consumos por personas, etapa de la oportunidad, URLs de servicios) van en `Calculadora_Solar_Config__mdt`; el código los lee con `SolarConfig`.
- **2026-12-21** · Pedir presupuesto reutiliza el contacto con el mismo email; si no existe, crea cuenta y contacto. Una simulación solo admite una solicitud.
- **2026-12-21** · Las comunicaciones comerciales son opcionales: con o sin ellas la solicitud de presupuesto se registra igual. Si el cliente las acepta, el contacto guarda la fecha y hora del consentimiento (prueba ante una reclamación).
- **2026-12-21** · Si PVGIS no responde, la producción se estima con valores medios y la simulación lo indica (`Fuente_Datos__c` = Estimación media).
- **2026-12-21** · Los tickets de los usuarios entran por la pestaña *Tickets* y los procesa el pipeline Ayentic: el triage se apoya en esta memoria y la documentación de cada ticket es su nota en `03 Tareas`.
- **2026-12-21** · Las reglas del pipeline viven en GitHub (`.github/ayentic.json`) y se cambian por PR; Salesforce muestra un espejo de solo lectura.
- **2026-12-21** · El plan de pruebas se ejecuta con `/run-test-plan` (navegador con capturas) y el resultado se vuelca en una copia del Excel; un KO se registra como incidencia en *Tickets*.
- **2026-12-22** · DR-0002: la fecha del consentimiento comercial la fija el servidor (`Datetime.now()`) cuando el cliente no la envía; el LWC solo manda `marketingAccepted`. Ver [[DR-0002 Error presupuesto con comunicaciones comerciales]].
- **2026-12-22** · DR-0002: `Contact.Description` se sigue sobrescribiendo con el texto del consentimiento al reutilizar un contacto; queda fuera del ticket.

## Dudas abiertas
- El plan de pruebas fija el consumo entre 100 y 100.000 kWh; la calculadora usa 500 a 50.000.
