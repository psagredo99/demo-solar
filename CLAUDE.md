# Calculadora Solar — demo de desarrollo con IA

Calculadora de autoconsumo en Salesforce para una comercializadora eléctrica ficticia: el cliente simula su instalación
solar y, si pide presupuesto, se crea una oportunidad. Datos ficticios.

## Antes de tocar código
1. Lee `memoria/00 Inicio.md` y las notas que enlaza (modelo de datos, glosario y frente activo).
2. Cada ticket tiene su nota en `memoria/03 Tareas/`. Si no existe, créala con la estructura de
   `.claude/templates/nota-tarea.md`: contexto, dudas resueltas, spec con criterios de aceptación, decisiones y resultado.
3. Las decisiones nuevas se apuntan, con fecha, en el frente activo (`memoria/07 Frentes/`).

## Convenciones de código
- **Controlador / service.** `SolarCalculatorController` (el del LWC) solo delega y convierte errores con `auraError`;
  la lógica va en `*Service`. Errores para el usuario con `SolarException`.
- Estados de la simulación con las constantes `STATUS_*` de `SolarCalculatorService`; los de los tickets con
  `TicketEstado`. Nunca literales.
- Parámetros de negocio en **`Calculadora_Solar_Config__mdt`** (registro `Default`), leídos con `SolarConfig.get()`.
  Nada fijo en el código: ni precios, ni límites, ni URLs.
- `with sharing` por defecto; consultas `WITH USER_MODE` y DML `Database.*(…, AccessLevel.USER_MODE)`.
- Callouts (PVGIS, Nominatim) en su service y nunca después de un DML.
- Tests en `SolarCalculatorTest` con `Assert.*` y el `ServiceMock` de callouts; el usuario de test con el permission
  set `Calculadora_Solar`.
- API `66.0`. Textos visibles en español.

## Pipeline Ayentic (ticket → GitHub → agentes)
- Pestaña *Tickets* (LWC `ticketPanel`: "Mis tickets", detalle y formulario con «Autorrellenar») → `TicketController` →
  `TicketService` → `GitHubService` (repo y label en `GitHub_Config__mdt` vía `GitHubConfig`; token en la Named
  Credential `GitHub_API`). Crea el `Dev_Request__c` y encola `TicketIssueJob`, que abre el issue (label `ayentic`)
  con el título `DR-xxxx · [Tipo] título`. La PR lleva el mismo título que su issue. Estados con `TicketEstado`.
- Orden: `github-issue-intake` (triage con **cuatro fuentes**: memoria del proyecto, registros de la org, código y flujo,
  permisos y configuración de quien reporta; las cita en el pre-análisis del issue) → **consulta**: respuesta
  propuesta en el issue y fin · **bug/mejora**: `salesforce-design` → `salesforce-admin` → `salesforce-developer` →
  `salesforce-unit-testing` → `salesforce-code-review` → `salesforce-documentation` → PR → validación con navegador
  (`ayentic-validate`) → merge humano → deploy en `demo-dev`.
- **Reglas del pipeline en `.github/ayentic.json`** (`umbralAsistido`, `modeloDesarrollo`, `modeloTriage`,
  `autoEscalado`, `advisor.activo`, `advisor.modelo`). Se cambian **solo por PR**. `.github/scripts/ayentic-reglas.sh`
  las valida y aplica los valores por defecto; `ayentic-config-sync` escribe un espejo de solo lectura en
  `Ayentic_Config__c`, que muestra la pestaña *Config Ticketing* (LWC `ayenticAdminPanel`).
- **Modo asistido** si score ≥ umbral, gravedad crítica, el advisor lo recomienda o el auto-escalado está desactivado:
  el workflow solo hace el triage y el ticket lo desarrolla una persona con Claude Code en local.
- **Ficha del ticket** (`Ticket_Record_Page`): `devRequestBanner` (clasificación, estado y camino) y `ticketResolution`
  (aceptar o rechazar una respuesta propuesta; rechazar relanza el triage como defecto confirmado).
- **Validación de usuario con IA** (`ayentic-validate`, sin personas): despliega la PR en `demo-dev`, la prueba con
  **sf-ui-skills** (`/probar-tarea`, navegador por JWT y capturas) con el usuario modelo de `.sf-ui/proyecto.md`, hace
  una vuelta de corrección si falla, genera una guía corta en Word y publica la evidencia en la PR y el issue
  (label `probado-dev` si pasa). La org no es un sandbox: el workflow aplica `.github/patches/sf-ui-guarda.patch` al
  plugin y exporta `SFUI_PERMITIR_ORG` con el Org Id que declara `proyecto.md`.
- Design, review y documentation corren siempre; admin, developer y unit-testing se saltan si
  `agent-output/pipeline-plan.md` dice `skip`. Cada agente trabaja en la rama de `agent-output/current-branch.md`,
  nunca en `main`. `agent-output/` no se versiona.
- **Modo CI**: sin preguntas (opción por defecto); `sf` CLI con la org `demo-dev`. Review con CAMBIOS NECESARIOS →
  una vuelta al developer y, si sigue, PR en borrador. Un solo comentario de resumen en la PR
  (`.claude/templates/pr-resumen.md`).
- Guarda de issue cerrado: antes de cada agente, `gh issue view $ISSUE_NUMBER --json state -q .state`; si es `CLOSED`,
  cierra la PR, borra la rama y termina.

| Workflow | Disparo | Hace |
|---|---|---|
| `ayentic-intake` | Label `ayentic` en un issue | Triage y, si es bug/mejora, agentes + PR |
| `ayentic-validate` | PR abierta (o la llama el intake) | Despliega la PR, prueba con navegador, guía y evidencia |
| `ayentic-deploy` | Merge de una PR que toca `force-app/` | Deploy en `demo-dev` sin tests y después los tests afectados (informativos); ticket Resuelto |
| `ayentic-issue-closed` | Issue cerrado | Cierra tickets que no estaban en el pipeline |
| `ayentic-config-sync` | Push a `main` que toca `.github/ayentic.json` | Espejo de las reglas en `Ayentic_Config__c` |

## Plan de pruebas
- `/run-test-plan` ejecuta casos del Excel de `pruebas/` con navegador y capturas, vuelca el resultado en una copia del
  Excel, genera el informe en Word y lo abre. Configuración en `.sf-ui/proyecto.md` (§ Plan de pruebas).
- Un KO se registra como incidencia en la pestaña *Tickets* y lo resuelve el pipeline.

## Entorno
| Alias | Uso |
|---|---|
| `demo-dev` (CI) · `demo-funcional` (local) | Developer Edition compartida de demos. Despliegue con `--test-level NoTestRun` |

Org compartida: no toques datos, usuarios, apps, layouts ni el tema de otras demos. Detalle en
`memoria/02 Contexto/Entorno de demo.md`.

## Herramientas
- Análisis estático: `sf code-analyzer run --target <ficheros>`.
- Tests: `sf apex run test -o demo-dev -n SolarCalculatorTest -c -r human -w 15`.
