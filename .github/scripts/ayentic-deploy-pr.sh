#!/usr/bin/env bash
# Ayentic · Despliega en demo-dev lo que cambia la rama actual respecto a main (solo force-app), para validarlo antes
# del merge. Lo usa el agente de validación (workflow ayentic-validate). Sale con 0 si despliega (o no hay nada que
# desplegar) y con 1 si falla, imprimiendo los errores de Salesforce.
# --ignore-conflicts: demo-dev es compartida y la verdad es la rama de la PR (el source tracking de otros
# despliegues no debe bloquear la validación).
# AYENTIC_RANGO cambia qué se compara: ayentic-deploy, tras el merge, usa "HEAD~1 HEAD" (lo que trajo la PR).
set -uo pipefail
git fetch -q origin main 2>/dev/null || true
RANGO=${AYENTIC_RANGO:-origin/main...HEAD}
# shellcheck disable=SC2086
mapfile -t FICHEROS < <(git diff --name-only --diff-filter=ACMR $RANGO -- force-app)
if [ "${#FICHEROS[@]}" -eq 0 ]; then
  echo "Sin cambios en force-app: nada que desplegar."
  exit 0
fi

# Los bundles (LWC, Aura, recursos estáticos en carpeta) se despliegan enteros
declare -A RUTAS
for f in "${FICHEROS[@]}"; do
  r=$(printf '%s' "$f" | sed -E 's#^(.*/(lwc|aura)/[^/]+)/.*#\1#; s#^(.*/staticresources/[^/]+)/.+#\1#')
  RUTAS["$r"]=1
done
ARGS=()
for r in "${!RUTAS[@]}"; do ARGS+=(--source-dir "$r"); done
echo "Despliego en demo-dev (${#RUTAS[@]} rutas): ${!RUTAS[*]}"

sf project deploy start -o demo-dev --wait 30 --ignore-conflicts --test-level NoTestRun "${ARGS[@]}" --json > /tmp/deploy-pr.json 2>/dev/null
RC=$?
echo "Resultado: $(jq -r '.result.status // .name // "desconocido"' /tmp/deploy-pr.json)"
if [ "$RC" -ne 0 ]; then
  jq -r '(.result.details.componentFailures // []) | (if type == "array" then . else [.] end) | .[] | "  \(.fullName): \(.problem)"' /tmp/deploy-pr.json
  jq -r '.message // empty' /tmp/deploy-pr.json | head -5
  exit 1
fi
