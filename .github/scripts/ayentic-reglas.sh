#!/usr/bin/env bash
# Ayentic · Reglas del pipeline. Lee .github/ayentic.json (fuente de verdad; se cambia por PR) y escribe en stdout
# líneas CLAVE=valor ya validadas. Las usan ayentic-intake (>> $GITHUB_ENV) y ayentic-config-sync (espejo en
# Salesforce), así los dos aplican los mismos valores por defecto. Fichero ausente o JSON inválido: todas por
# defecto; un valor ausente o no admitido: el de ese campo por defecto.
set -uo pipefail

FICHERO=${1:-.github/ayentic.json}
if ! CFG=$(jq -ce 'objects' "$FICHERO" 2>/dev/null); then
  echo "::warning::$FICHERO falta o no es un objeto JSON: se usan las reglas por defecto" >&2
  CFG='{}'
fi
leer() { printf '%s' "$CFG" | jq -r "$1" 2>/dev/null; }

UMBRAL=$(leer '.umbralAsistido')
MODEL_DEV=$(leer '.modeloDesarrollo')
MODEL_TRIAGE=$(leer '.modeloTriage')
AUTO=$(leer '.autoEscalado')
ADV_ACTIVO=$(leer '.advisor.activo')
ADV_MODELO=$(leer '.advisor.modelo')

case "$UMBRAL" in [1-5]) ;; *) UMBRAL=4 ;; esac
case "$MODEL_DEV" in claude-opus-5-5|claude-sonnet-5-5) ;; *) MODEL_DEV=claude-opus-5-5 ;; esac
case "$MODEL_TRIAGE" in claude-opus-5-5|claude-sonnet-5-5) ;; *) MODEL_TRIAGE=claude-sonnet-5-5 ;; esac
[ "$AUTO" = false ] || AUTO=true
[ "$ADV_ACTIVO" = false ] || ADV_ACTIVO=true
# Advisors que acepta el ejecutor claude-sonnet-5-5 de ayentic-decision.sh (entre los modelos del proyecto)
case "$ADV_MODELO" in claude-opus-5-5|claude-sonnet-5-5) ;; *) ADV_MODELO=claude-opus-5-5 ;; esac

printf '%s\n' "UMBRAL_ASISTIDO=$UMBRAL" "MODEL_DEV=$MODEL_DEV" "MODEL_TRIAGE=$MODEL_TRIAGE" \
  "AUTO_ESCALADO=$AUTO" "ADVISOR_ACTIVO=$ADV_ACTIVO" "ADVISOR_MODELO=$ADV_MODELO"
