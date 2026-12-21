---
name: run-test-plan
description: Ejecuta casos del plan de pruebas en Excel contra la org de Salesforce como un usuario real (sf-ui-skills, navegador con capturas), deja la evidencia, vuelca Estado, Resultado obtenido, Fecha y Ejecutor en una copia del Excel y genera el informe de ejecución en Word. Úsala cuando pidan ejecutar, pasar o lanzar el plan de pruebas, unos casos CP-xxx, un ciclo o la batería de la demo.
argument-hint: "[demo | CP-003,CP-007 | ciclo C01 | prioridad alta | todo] [plan.xlsx]"
---

# /run-test-plan: del plan de pruebas en Excel al plan ejecutado con evidencias

Invocación, sin más prompt:

| Invocación | Casos |
|---|---|
| `/run-test-plan` o `/run-test-plan demo` | La batería de demo de `.sf-ui/proyecto.md` (§ Plan de pruebas) |
| `/run-test-plan CP-003,CP-073` | Esos casos |
| `/run-test-plan ciclo C04` · `/run-test-plan prioridad alta` | Filtro por ciclo o prioridad |
| `/run-test-plan todo` | Todo el plan. Avisa antes de lanzar: son muchos casos y bastantes son MANUAL |
| `/run-test-plan calentar` | No ejecuta casos: abre ya la sesión de navegador de cada rol (login JWT y primera carga de Lightning, unos 40 s) para que la ejecución de después arranque al instante. Se cierra sola tras 30 min sin uso |

El plan es el que diga `proyecto.md` o el `.xlsx` que pasen. Tú eres el **padre**: preparas, repartes y cierras.
El navegador lo maneja un agente; tú no lees capturas salvo para comprobar la evidencia final.

Rutas: `<skill>` = esta carpeta; `<plugin>` = la ruta del plugin sf-ui-skills de `proyecto.md`; `<run>` =
`.sf-ui/resultados/evidencias/PLAN-<AAAAMMDD-HHMM>/`.

**Salida estandarizada.** Al usuario solo le llegan tres cosas: las líneas de preparación de §1, el seguimiento
de §3 y el panel final de §4.6. La preparación, el reparto y el cierre van sin comentarios. La única excepción es un error que
impida seguir: una línea `⛔ <qué falla> · <qué hacer>` y paras.

## 1. Preparación (sin preguntar si todo está)

Lo **primero**, antes de cualquier comando: `🧪 /run-test-plan · preparando · <alias org> · PLAN-<AAAAMMDD-HHMM>`.
Después, una línea al cerrar cada paso: `✅ sesión <rol>` (o `✅ sesión <rol> reutilizada`) · `✅ <n> casos del
plan` · `✅ plan de ejecución`. Sin más texto.

**Sesión primero.** Lo primero de todo, antes de leer nada, abre en segundo plano la sesión de cada rol con la
etiqueta fija `demo-<rol>` (`sesion.js abrir <username admin> <username> demo-<rol> --client-id … --clave …`, con
`SFUI_PERMITIR_ORG`). Si ya estaba abierta (`calentar`), se reutiliza al momento. Con `calentar`, para aquí.

1. Lee `.sf-ui/proyecto.md` entero y sigue `<plugin>/referencias/preparacion.md` §1–2, con la excepción de la
   guarda que declara `proyecto.md` (`SFUI_PERMITIR_ORG`): expórtala en cada comando que abra sesión.
2. `node <skill>/plan.js` necesita `<skill>/node_modules`: si falta, `npm install --prefix <skill>`.
3. Casos: `node <skill>/plan.js leer <plan.xlsx> [--casos …|--ciclo …|--prioridad …]`. Si `faltan` trae ids, dilo
   y sigue con los demás.

## 2. Plan de ejecución

**Batería de la demo** (sin argumentos o `demo`) **con `.sf-ui/plan-demo.md`**: cópialo tal cual a `<run>/plan.md`
(`cp`) y no redactes nada. Si los casos del plan no coinciden con los de esa batería, redáctalo como sigue.

En los demás casos, escribe `<run>/plan.md`, una fila por caso:

- **Vía**: UI (lo que el usuario ve y hace), API (lo que se comprueba en registros: la oportunidad creada, sus
  campos) o MANUAL (lo que `proyecto.md` declara MANUAL: tablet, catalán, cortes de conexión, REST, anti-bots…).
  Un caso con efecto en pantalla va siempre por UI, y por API además si el esperado habla de registros.
- **Rol** de la tabla de usuarios modelo de `proyecto.md`, según el Perfil del caso.
- **Adaptación**: si la app no coincide con el plan (límites, textos, nombres de botones), el caso se ejecuta con
  la intención del plan y la diferencia se anota; no es un KO salvo que el comportamiento esperado no exista.
- Encadena los casos en el orden del recorrido del usuario (dirección → superficie → orientación → consumo →
  resultado → presupuesto → CRM): una sola simulación sirve a varios casos.

## 3. Ejecutar

Un agente para todo el lote, con la sesión ya abierta de cada rol (etiqueta `demo-<rol>`; no la cierra: se
reutiliza en la siguiente ejecución y caduca sola):

- `subagent_type: sf-ui-skills:ui-tester` si el plugin está cargado; si no, `general-purpose` con la instrucción de
  leer y seguir `<plugin>/agents/ui-tester.md` como si fuera su definición. `model: sonnet` salvo que pidan otro.
- Brief, con rutas absolutas: raíz del plugin, raíz del proyecto, `proyecto.md`, `<run>/plan.md`, la carpeta de
  evidencia `<run>`, el username de cada rol, `SFUI_PERMITIR_ORG` y estas reglas:
  - Al abrir sesión, el **alias de admin es el username** del admin, no el alias (el login JWT lo borra).
  - Lee antes `.sf-ui/lightning.local.js` (trampas ya conocidas de esta app) y añade las nuevas. **Usa los tramos
    de `ui.recorrido`** (inicio, dirección, tejado, consumo, calcular, presupuesto, nueva simulación) en vez de
    explorar la pantalla: cada tramo deja la pantalla lista para la captura y devuelve lo observado. No leas las
    guías de referencia del plugin salvo que un tramo falle. Agrupa varios casos en un mismo bloque de `sesion.js`.
  - Capturas `cpNNN-<qué-muestra>.png` en `<run>`, con marcas sobre lo que demuestra el esperado.
  - Datos con el prefijo de `proyecto.md`; al terminar, bórralos con el admin **salvo los de un caso KO**: esos se
    quedan (el triage del ticket los busca en la org y «Autorrellenar» parte de la última simulación). Lista sus
    Ids en el informe.
  - Además del informe, escribe `<run>/resultados.json`:
    `[{ "id": "CP-003", "estado": "OK|KO|Bloqueado|No aplica|Pendiente", "obtenido": "una o dos frases con lo
    que se vio", "ejecutor": "Claude · sf-ui-skills (<rol>)", "incidencia": "si KO, el defecto en una línea",
    "observaciones": "capturas: cp003-….png; diferencias con el plan" }]`.
    MANUAL = `Pendiente` con lo que hay que comprobar a mano en observaciones; NO CONCLUYENTE = `Bloqueado`.
  - **Progreso**: escribe en `<run>/progreso.log` una línea por evento, solo añadiendo y en este formato exacto:
    al empezar un caso `▶ CP-007 · <título>`; al acabarlo `✅|❌|⚠️|👤 CP-007 · OK|KO|Bloqueado|Manual · <lo
    observado en una línea>`; y al terminar todo, `🏁 FIN`. Escríbelo en el momento, no al final.

**Seguimiento en vivo (tú, mientras corre el agente).** Lanza el agente en segundo plano y, antes de esperarlo,
arma un `Monitor` (`timeout_ms: 1800000`, descripción `run-test-plan`; `<n>` = número de casos) que emita cada línea nueva:

```bash
N=<n>; f="<run>/progreso.log"; n=0; k=0; while :; do if [ -f "$f" ]; then m=$(wc -l <"$f"); if [ "$m" -gt "$n" ]; then c=$(sed -n "$((n+1)),${m}p" "$f"); n=$m; while IFS= read -r l; do case "$l" in "▶"*) k=$((k+1));; esac; case "$l" in "🏁"*) echo "🏁 fin de la ejecución"; exit 0;; *) echo "[$k/$N] $l";; esac; done <<<"$c"; fi; fi; sleep 1; done
```

El Monitor ya enseña cada línea al usuario, con contador (`[2/5] ✅ CP-003 · OK · …`). **No repitas ni
comentes sus eventos**: si te despierta uno, termina el turno sin escribir nada. Tu único texto mientras corre:

- Al lanzar, la lista de casos pendientes: `🧪 <n> casos` y debajo `⏳ CP-007 · <título>` por caso.
- Si pasan 3 minutos sin eventos, o el agente acaba sin `🏁`: `⚠️ sin progreso desde CP-0xx` y lo que sepas.
- Al acabar, sigue con §4 sin escribir nada hasta el panel final.

## 4. Cerrar

1. **Excel ejecutado**: `node <skill>/plan.js volcar <plan.xlsx> <run>/resultados.json "<run>/<nombre del plan> -
   Ejecutado <AAAA-MM-DD>.xlsx"`. Nunca sobrescribas el original. Si `noEncontrados`, dilo.
   Las capturas de cada caso (campo `capturas` o los `.png` citados en `observaciones`, en `<run>`) quedan
   **incrustadas** en una pestaña «Evidencias», y la celda Observaciones del caso enlaza a ellas (y vuelta).
2. **`<run>/evidencia.md`**, como en `<plugin>/skills/probar-tarea/SKILL.md` §4: cabecera (entorno, roles, fecha,
   commit `git rev-parse --short HEAD` o «código de la org»), y por caso: id y título, vía, ✅ ❌ ⚠️ 👤, una línea
   de lo obtenido y sus capturas. Mira dos o tres capturas para confirmar que dicen lo que el informe dice.
3. **Informe en Word**: desde `<run>`, `pandoc evidencia.md -o "Informe de ejecución <AAAA-MM-DD>.docx"
   --resource-path=.` (pandoc: `pandoc` del PATH o la ruta de `proyecto.md`).
4. En `<run>` solo quedan: las capturas enlazadas, `evidencia.md`, `resultados.json`, el Excel ejecutado y el Word.
   Borra `plan.md`, `progreso.log` y lo demás. Restaura el alias del admin (`sf alias set <alias>=<username>`). La sesión
   `demo-<rol>` se queda abierta.
5. **Abre el Excel ejecutado** en la aplicación por defecto, sin esperar a que se cierre: en Windows
   `powershell -NoProfile -Command "Invoke-Item '<ruta del Excel>'"`; en macOS `open`; en Linux `xdg-open`.
   En CI (`CI=true`) no se abre.
6. **Panel final**: tu único mensaje al acabar, con este formato exacto y nada más (ni introducción, ni
   comentarios, ni preguntas). Las filas, en el orden de ejecución; «Resultado» es lo observado en una línea.

   ```
   🏁 /run-test-plan · <n> casos · <alias org> · PLAN-<AAAAMMDD-HHMM> · <mm:ss>

   | # | Caso | Estado | Resultado | Captura |
   |---|---|---|---|---|
   | 1 | CP-007 · <título> | ✅ OK | <lo observado> | cp007-….png |
   | 5 | CP-071 · <título> | ❌ KO | <lo observado> | cp071-….png |

   Resultado: ✅ <n> · ❌ <n> · ⚠️ <n> · 👤 <n>

   ❌ CP-071 · <defecto en una línea> · Fix propuesto: <una línea, sin aplicarlo>
   👤 CP-0xx · <qué hay que comprobar a mano>

   📊 Excel: <ruta completa>
   📄 Word: <ruta completa>

   ➡️ Siguiente: registrar CP-071 en la org → App Launcher → Tickets → Incidencia → Autorrellenar → Crear ticket
   ```

   Las líneas ❌ y 👤 solo si hay casos así; la de «Siguiente» solo si hay un KO (si no, `➡️ Siguiente: nada
   pendiente`). No registres el ticket tú ni abras el issue en GitHub: el ticket lo crea la persona en la org y
   eso lanza el pipeline.
