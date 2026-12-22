---
tipo: contexto
actualizado: 2026-12-21
---
# Modelo de datos

## Recorrido del usuario (LWC `solarCalculator`, pestaña *Calculadora Solar*)
1. **Dirección**: búsqueda con geocodificación (`SolarGeocodingService`, OpenStreetMap Nominatim). Sin resultados → «No hemos encontrado esa dirección. Prueba a añadir el municipio.»
2. **Superficie**: clics sobre el mapa satélite (Leaflet) marcan las esquinas del tejado; la superficie se calcula al vuelo.
3. **Inclinación y orientación**: tarjetas de inclinación y deslizador de orientación (−180° a 180°, 0 = sur).
4. **Consumo**: anual conocido (500 a 50.000 kWh) o estimado por personas del hogar; franja horaria de presencia.
5. **Calcular** → `SolarCalculatorService.calculateAndSave`: producción con PVGIS (`SolarPvgisService`; si no responde, estimación media), paneles, kWp, ahorro, retorno, autoconsumo e impacto. Guarda la `Simulacion_Solar__c`.
6. **Solicitar presupuesto** → `SolarQuoteService.requestQuote`: valida nombre, apellidos, email, teléfono español y privacidad; reutiliza el contacto con el mismo email o crea Cuenta + Contacto; crea la **Oportunidad** (etapa y días de cierre de la configuración, origen Web) con rol de contacto principal; la simulación pasa a *Presupuesto solicitado* y queda enlazada. Si se aceptan comunicaciones comerciales, el contacto guarda la fecha y hora del consentimiento, siempre del servidor (`QuoteRequest.marketingAcceptedAt` está obsoleta).

## Objetos
| Objeto | Para qué | Campos clave |
|---|---|---|
| `Simulacion_Solar__c` (SIM-xxxxx) | Cada cálculo | `Estado__c` (Simulada · No viable · Presupuesto solicitado), dirección (`Calle__c`, `Numero__c`, `Codigo_Postal__c`, `Municipio__c`, `Provincia__c`, `Latitud__c`, `Longitud__c`), `Superficie_m2__c`, `Puntos_Tejado__c`, `Inclinacion__c`, `Orientacion__c`, `Consumo_Anual_kWh__c`, `Personas_Hogar__c`, `Horario__c`, resultado (`Numero_Paneles__c`, `Potencia_kWp__c`, `Produccion_Anual_kWh__c`, `Ahorro_Anual__c`, `Retorno_Anos__c`, `Inversion_Estimada__c`…), `Fuente_Datos__c` (PVGIS · Estimación media), `Oportunidad__c`, `Cuenta__c`, `Contacto__c` |
| `Opportunity` | Solicitud de presupuesto | Nombre «Autoconsumo <kWp> kWp – <apellidos> – <municipio>», `StageName` de la config, `LeadSource` = Web, importe = inversión estimada |
| `Contact` / `Account` | Cliente que pide presupuesto | Se reutiliza el contacto con el mismo email |
| `Calculadora_Solar_Config__mdt` (registro `Default`) | Parámetros de negocio | Potencia y superficie del panel, paneles mín./máx., aprovechamiento del tejado, pérdidas, % de autoconsumo por franja, precio de la energía y del excedente, costes, consumo por personas, etapa y días de cierre de la oportunidad, URLs y timeout de PVGIS y Nominatim |
| `Dev_Request__c` (DR-xxxx) | Ticket del panel *Tickets* | Ver pipeline Ayentic en `CLAUDE.md` |

## Código
| Pieza | Qué hace |
|---|---|
| `SolarCalculatorController` | Controlador del LWC: solo delega y convierte errores (`auraError`) |
| `SolarCalculatorService` | Cálculo y guardado; constantes `STATUS_*` y mensajes `MSG_*` |
| `SolarQuoteService` | Solicitud de presupuesto: validaciones, contacto, oportunidad |
| `SolarGeocodingService` / `SolarPvgisService` | Callouts a Nominatim y PVGIS |
| `SolarConfig` | Lee `Calculadora_Solar_Config__mdt` (`SolarConfig.get()`) |
| `SolarException` | Errores con mensaje para el usuario |
| `SolarCalculatorTest` | Tests de toda la calculadora (callouts con `ServiceMock`) |
| (fuera del repo) | La batería virtual (`bateriaVirtualResumen`) es de otra demo de la org: no se versiona ni se toca |

## Permisos
- `Calculadora_Solar`: usar la calculadora, leer y crear simulaciones, crear cuentas, contactos y oportunidades.
- `Tickets_Ayentic`: panel de tickets. `Ayentic_Admin`: pestaña *Config Ticketing*.
- `SOL_PS_PruebasUsuario`: acceso de la app de conexión (JWT) de las pruebas con navegador.
