#!/bin/bash
# Comentario de resumen de la PR (formato de .claude/templates/pr-resumen.md), para que el orquestador no lo improvise.
# uso: ayentic-resumen.sh DIS ADM DEV TST REV MEM "filas de avisos" > fichero.md
#   estados: ✅ hecho · ⏭️ saltado · 🟡 avisos · ❌ fallo · ⏳ pendiente
#   avisos:  filas "| 🟢 OK | Origen | detalle |" separadas por salto de línea
# Lee de agent-output/: current-branch.md, resumen-cambios.md (2-3 líneas), tests.md (filas de la tabla de tests,
# opcional), design-requirements.md y review-verdict.md. Necesita ISSUE_NUMBER y gh autenticado.
set -u
B=$(tr -d '[:space:]' < agent-output/current-branch.md)
TITULO=$(gh issue view "$ISSUE_NUMBER" --json title -q .title)
DR=$(printf '%s' "$TITULO" | grep -oE '^DR-[0-9]+' || true)

FILAS=""
while IFS=$'\t' read -r st f; do
  case "$f" in *-meta.xml|agent-output/*|evidencias/*) continue;; esac
  case "$st" in A) a="🆕 Nuevo";; D) a="🗑️ Borrado";; *) a="✏️ Modificado";; esac
  case "$f" in
    memoria/*) t="📚 Memoria"; c=$(basename "$f" .md);;
    */lwc/*) t="🖥️ LWC"; c=$(echo "$f" | sed -E 's#.*/lwc/([^/]+)/.*#\1#');;
    *Test.cls) t="🧪 Test Apex"; c=$(basename "$f" .cls);;
    *.cls) t="⚡ Clase Apex"; c=$(basename "$f" .cls);;
    *.trigger) t="🧩 Trigger"; c=$(basename "$f" .trigger);;
    */fields/*) t="🗂️ Campo"; c=$(basename "$f");;
    */customMetadata/*) t="⚙️ Custom Metadata"; c=$(basename "$f");;
    */permissionsets/*) t="🔐 Permission set"; c=$(basename "$f");;
    *) t="📄 Otro"; c=$(basename "$f");;
  esac
  FILAS+="| $t | \`$c\` | $a |"$'\n'
done < <(git -c core.quotepath=off diff --name-status main..."$B")
FILAS=$(printf '%s' "$FILAS" | sort -u)
N=$(printf '%s\n' "$FILAS" | grep -c '^|')

leer() { [ -s "agent-output/$1" ] && cat "agent-output/$1" || printf '%s' "$2"; }

cat <<MD
## 🤖 Ayentic · PR del issue #$ISSUE_NUMBER
**${TITULO#*· }** · ticket \`${DR:-?}\`

### 📝 Resumen de cambios
$(leer resumen-cambios.md "⏳ Pendiente")

### 📦 Elementos ($N)
| Tipo | Componente | Acción |
|---|---|---|
$FILAS

### 🧪 Tests y cobertura
| Métrica | Valor |
|---|---|
$(leer tests.md "| Tests | N/A (se ejecutan en el deploy) |")

### ⚠️ Errores y avisos
| Sev | Origen | Detalle |
|---|---|---|
${7:-| 🟢 OK | Pipeline | Sin avisos |}

### 🔎 Pipeline
| 🧭 Diseño | 🗂️ Admin | 🛠️ Dev | 🧪 Tests | 🔎 Review | 📚 Memoria | 🚀 Deploy DEV |
|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| $1 | $2 | $3 | $4 | $5 | $6 | ⏳ |

<details><summary>📋 Spec y criterios de aceptación</summary>

$(leer design-requirements.md "—")
</details>

<details><summary>🔎 Veredicto del code review</summary>

$(leer review-verdict.md "⏳ Pendiente")
</details>
MD
