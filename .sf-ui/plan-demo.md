# Plan de ejecución · batería de la demo · demo-funcional (dev)

Rol único: comercial (funcional.demobv@agentforce.com). Sesión `demo-comercial` (se abre o reutiliza en la preparación).
Orden del recorrido: una sola simulación (Granollers) sirve a CP-003, CP-013, CP-073 y la primera solicitud de CP-071.

| # | Caso | Título | Vía | Rol | Adaptación / notas |
|---|---|---|---|---|---|
| 1 | CP-007 | Dirección inexistente (CA-02) | UI | comercial | «Calle Inventada 99999, Xyzzz». El texto de MSG-01 cambia (diferencia conocida): OK si hay error en `role="alert"` y no se puede continuar. |
| 2 | CP-003 | Dirección válida: mapa satélite, zoom y marcador (CA-01) | UI | comercial | Carrer d'Anselm Clavé 14, 08401 Granollers (Barcelona). Seleccionar sugerencia; mapa satélite, marcador, continuar habilitado. |
| 3 | CP-013 | Marcado de 4 vértices y cierre del polígono (CA-03) | UI | comercial | 4 clics en esquinas del tejado; polígono relleno; superficie con 1 decimal y coma en panel y «Tu selección». |
| 4 | CP-073 | Alta de oportunidad al confirmar (CA-11) | UI + API | comercial | 30°/Sur, consumo 4200 kWh. Presupuesto con Nombre/Apellidos `PRUEBA-…`, email `cp073@pruebas.example.com` (el plan dice alta.cp1@pruebas.es; se usa el dominio de pruebas), SIN marcar comunicaciones comerciales. API: Opportunity (Prospecting, origen Web), Contact, Account, Simulacion_Solar__c enlazada con los valores introducidos. |
| 5 | CP-071 | Consentimiento comercial opcional | UI + API | comercial | Primera solicitud = la de CP-073 (desmarcada). Segunda: «Nueva simulación» (o reutilizar resultado) y presupuesto con `cp071@pruebas.example.com` MARCANDO la casilla. API: ambas oportunidades existen y CS_Consentimiento_Comercial__c (o el campo equivalente) refleja false / true. |

Evidencia (CP-073 y CP-071): con `presupuesto({ …, antesDeEnviar })` captura el formulario con las casillas marcadas antes de enviar, y después el `aviso` (éxito o error) marcado. Ver «Evidencia de un bug» en `lightning.local.js`.

Limpieza: borrar con el admin Opportunity, Contact, Account y Simulacion_Solar__c creados, salvo los de un caso KO.
