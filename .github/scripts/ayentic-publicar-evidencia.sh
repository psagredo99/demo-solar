#!/usr/bin/env bash
# Ayentic · Publica la evidencia de la prueba de usuario (sf-ui-skills) para la revisión humana:
#   1. copia evidencia.md, las capturas y la guía .docx a evidencias/<DR>/ de la rama de la PR (commit + push);
#   2. comenta en la PR la evidencia con las capturas en línea (enlazadas al commit, no cambian si la rama avanza);
#   3. comenta en el issue el resultado con el enlace y, si es PASS, le pone la label probado-dev.
# Uso: ayentic-publicar-evidencia.sh <carpeta de evidencia> <DR> <PR> <ISSUE> <PASS|FAIL|PARCIAL|NO CONCLUYENTE>
set -euo pipefail
SRC=$1; DR=$2; PR=$3; ISSUE=$4; RES=$5
REPO=${GITHUB_REPOSITORY:?Falta GITHUB_REPOSITORY (owner/repo)}
[ -f "$SRC/evidencia.md" ] || { echo "Falta $SRC/evidencia.md"; exit 1; }

DEST="evidencias/$DR"
mkdir -p "$DEST"
cp "$SRC"/evidencia.md "$DEST"/
find "$SRC" -maxdepth 1 \( -name '*.png' -o -name '*.docx' \) -exec cp {} "$DEST"/ \;
git add "$DEST"
git commit -q -m "test($DR): evidencia de la prueba de usuario ($RES)" || echo "Sin cambios en la evidencia."
RAMA=$(git rev-parse --abbrev-ref HEAD)
git push -q origin "HEAD:$RAMA"
SHA=$(git rev-parse HEAD)
BASE="https://github.com/$REPO/blob/$SHA/$DEST"

{
  echo "## 🧪 Ayentic · Prueba de usuario (sf-ui-skills) · **$RES**"
  echo
  sed -E "s#\]\(([A-Za-z0-9._-]+\.png)\)#](${BASE}/\1?raw=true)#g" "$DEST/evidencia.md"
  GUIA=$(find "$DEST" -maxdepth 1 -name '*.docx' | head -1)
  if [ -n "$GUIA" ]; then
    echo
    echo "📄 **Guía de usuario generada:** [$(basename "$GUIA")](${BASE}/$(basename "$GUIA")?raw=true)"
  fi
  echo
  echo "---"
  echo "_Validado por el agente de pruebas de usuario navegando demo-dev con un usuario modelo. La revisión y el merge son de una persona._"
} > /tmp/evidencia-pr.md
URL=$(gh pr comment "$PR" -R "$REPO" --body-file /tmp/evidencia-pr.md)

case "$RES" in
  PASS) ICONO="✅"; TEXTO="validado en DEV" ;;
  FAIL) ICONO="❌"; TEXTO="la validación en DEV ha fallado" ;;
  *)    ICONO="⚠️"; TEXTO="validación en DEV no concluyente" ;;
esac
gh issue comment "$ISSUE" -R "$REPO" --body "$ICONO **Ayentic · $DR, $TEXTO** (prueba de usuario con capturas). Evidencia: $URL. La PR #$PR la revisa y la fusiona una persona." >/dev/null
[ "$RES" = "PASS" ] && gh issue edit "$ISSUE" -R "$REPO" --add-label probado-dev >/dev/null || true
echo "Publicado: $URL"
