# Proyecto para /probar-tarea y /documentar

Las skills y los agentes de sf-ui-skills leen este fichero entero y lo pasan en cada brief. Calculadora Solar de una
comercializadora eléctrica ficticia («Comercializadora Demo»): el cliente simula una instalación de autoconsumo y, si
le interesa, pide presupuesto, que se registra como oportunidad en Salesforce. Datos ficticios.

## Entornos

| Entorno | Alias de admin  | clientId de la ECA | Idioma | Extensiones |
| ------- | --------------- | ------------------ | ------ | ----------- |
| dev     | demo-funcional  | 3MVG9HtWXcDGV.nEr9dEFi2ebzpwqCYDu3Syd.TUfH_l8YBlRoWVk49WZESo7tj7Q.L63KXKGJMWfEb46qlhN | es | — |

- **Clave JWT**: `~/.sf-ui/demo-solar/jwt.key`, fuera del repo. El certificado público, `jwt.crt`, al lado.
- **Prefijo** de la metadata de pruebas (ECA y permission set): `SOL`.
- **Por defecto**: `dev`.
- **Versión de la API**: `66.0`.
- **La org no es un sandbox**: es una Developer Edition de demo (`IsSandbox = false`, Org Id `00Dfj00000RaCMTEA3`).
  La guarda de `sesion.js` solo la deja pasar con `SFUI_PERMITIR_ORG=00Dfj00000RaCMTEA3` en el entorno. La guarda
  de `preparacion.md` (§2.1 y §4.1) se da por cumplida en esta org con esa misma excepción; en ninguna otra.
- **Org compartida** con otras demos (app «Demo», otro administrador): no se tocan usuarios, perfiles, apps ni datos
  que no sean de esta demo.

## Usuarios modelo

| Rol       | Username                        | Perfil                    | Cuándo usarlo |
| --------- | ------------------------------- | ------------------------- | ------------- |
| comercial | funcional.demobv@agentforce.com | Administrador del sistema + PS `SOL_PS_PruebasUsuario` | Por defecto, para todo: el «usuario final» que simula y el comercial o administrador funcional que revisa la oportunidad en el CRM. Provisional: en la org solo queda una licencia Salesforce y las Platform no ven Oportunidades. |

## Desarrollo y gestor de issues

- **Rama base** para el diff: `origin/main`.
- **Gestor**: `github`. Repositorio: el de `origin` (`gh repo view --json nameWithOwner -q .nameWithOwner`). Las HU
  son issues con la label `ayentic` titulados `DR-xxxx · [Tipo] título`; los criterios, en su cuerpo o en la nota
  `memoria/03 Tareas/` del ticket. Los casos del plan de pruebas se identifican por su id (`CP-xxx`).
- **Etiqueta de probado**: `probado-dev`.
- **La evidencia de un ticket va a su PR**: el workflow `ayentic-validate` copia `evidencia.md` y sus PNG a
  `evidencias/<DR>/` en la rama de la PR y publica `evidencia.md` como comentario, con las imágenes enlazadas a
  `https://github.com/<repo>/blob/<rama>/evidencias/<DR>/<captura>.png?raw=true`. La PR la aprueba siempre una
  persona. La evidencia de `/run-test-plan` se queda en `.sf-ui/resultados/evidencias/PLAN-<fecha>/`.

## Dominio

- App **Calculadora Solar** (`Solar_Calculator`), pestaña *Calculadora Solar* con el LWC `solarCalculator`: un
  asistente de 4 pasos sobre un mapa satélite (Leaflet) y una pantalla de resultado.
  1. **Dirección**: campo «Dirección de tu vivienda» y botón de búsqueda; lista «Resultados de la búsqueda»; error
     en un `role="alert"`.
  2. **Superficie**: clics sobre el mapa marcan las esquinas del tejado; «Superficie: N m²»; botones «Deshacer
     último punto» y «Borrar puntos».
  3. **Inclinación y orientación**: tarjetas de inclinación y deslizador «Orientación del tejado (grados)».
  4. **Consumo**: interruptor «¿Conoces tu consumo anual?»; con Sí, «Consumo anual (kWh)» entre 500 y 50.000; con
     No, tarjetas de personas en el hogar; y franja «¿Cuándo hay alguien en casa?».
  - Navegación con «Volver» y el botón principal (continuar / calcular). Resumen «Tu selección» a la derecha.
  - **Resultado**: paneles, kWp, kWh/año, ahorro, gráfico mensual; botones «Modificar datos», «Nueva simulación» y
    «Solicitar presupuesto».
  - **Solicitar presupuesto** (modal): Nombre, Apellidos, Email, Teléfono (español). Al enviar crea Cuenta, Contacto
    (o reutiliza el del mismo email), **Oportunidad** (etapa `Prospecting`, origen `Web`) con rol de contacto, y
    enlaza la `Simulacion_Solar__c`. Mensaje «¡Solicitud registrada!…» y botón «Ver oportunidad».
- Objetos: `Simulacion_Solar__c` (dirección, coordenadas, superficie, inclinación, orientación, consumo, resultado,
  `Oportunidad__c`, `Cuenta__c`, `Contacto__c`), `Opportunity`, `Contact`, `Account`.
- Parámetros en el Custom Metadata `Calculadora_Solar_Config__mdt.Default`.

## Integraciones

- **Geocodificación** (búsqueda de direcciones) y **PVGIS** (irradiación, Comisión Europea): servicios públicos
  reales, sin simular. Si no responden, el caso es NO CONCLUYENTE, no FAIL.
- **Teselas del mapa satélite**: servicio público; el mapa puede tardar unos segundos en pintarse.

## Qué es MANUAL

- Gestos táctiles (pellizcar en tablet), sesión en catalán, cortes de conexión y reintentos, llamadas REST directas
  y anti-bots.

## Datos de prueba

- Dirección de referencia del plan: «Carrer d'Anselm Clavé 14, 08401 Granollers (Barcelona)».
- Todo lo que cree una prueba lleva `PRUEBA-` en el nombre o los apellidos y un email `@pruebas.example.com`.
  Al terminar se borran la oportunidad, el contacto, la cuenta y la simulación creados.

## Plan de pruebas (/run-test-plan)

- **Plan**: `pruebas/Plan de Pruebas Calculadora Solar.xlsx` (hoja «Casos de Prueba»; no se versiona mientras nombre
  al cliente).
- **Batería de demo** (`/run-test-plan` sin argumentos), en este orden: `CP-007, CP-003, CP-013, CP-073, CP-071`.
  CP-073 pide presupuesto sin marcar las comunicaciones comerciales; CP-071, con otro email (`cp071@pruebas.example.com`),
  marcándolas: las dos solicitudes deben registrarse.
- **Plugin sf-ui-skills**: en local, la carpeta `plugin` del clon de sf-ui-skills (variable `SFUI_PLUGIN`, o `~/sf-skills/plugin`); en CI, `/tmp/sf-ui-skills/plugin`.
- **pandoc**: el del PATH; en Windows, si no está, `%LOCALAPPDATA%/Pandoc/pandoc.exe`.
- **Diferencias conocidas** entre el plan y la calculadora actual: consumo de 500 a 50.000 kWh (el plan dice 100 a
  100.000); el texto de MSG-01 cambia; el «Usuario final» del plan es anónimo en web, aquí es un usuario interno.
