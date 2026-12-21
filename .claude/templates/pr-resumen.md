# Comentario de resumen de la PR

Un único comentario por PR. Se publica tras el diseño y se edita al terminar cada etapa
(`gh pr comment <pr> --edit-last --body-file <fichero>`). Todo en español; lo largo, plegado en `<details>`.

- **Elementos:** de `git diff --name-status main...<rama>`, una fila por componente (`.cls` o
  `.trigger` junto con su `-meta.xml`), sin `agent-output/**`.
- **Tests:** si cambió Apex, `sf apex run test -o demo-dev -n "<Test1,Test2>" -c -r json -w 15`
  (`result.summary.testRunCoverage` y `result.coverage.coverage[].coveredPercent`; 🟢 ≥ 75 %, si no 🟡).
  Si no cambió Apex o las clases aún no están en la org, «N/A (se ejecutan en el deploy)».
- **Pipeline:** ⏭️ saltado (según pipeline-plan.md) · ✅ hecho · 🟡 con avisos · ❌ fallo · ⏳ pendiente.

```markdown
## 🤖 Ayentic · PR del issue #<n>
**<título>** · ticket `DR-xxxx`

### 📝 Resumen de cambios
<2-3 líneas en lenguaje llano>

### 📦 Elementos (<n>)
| Tipo | Componente | Acción |
|---|---|---|
| ⚡ Clase Apex / 🧪 Test Apex / 🧩 Trigger / 🗂️ Campo / ⚙️ Custom Metadata / 🔐 Permission set / 🖥️ LWC / 📚 Memoria | `<nombre>` | 🆕 Nuevo / ✏️ Modificado / 🗑️ Borrado |

### 🧪 Tests y cobertura
| Métrica | Valor |
|---|---|
| Tests | ✅ <ok>/<total> |
| Cobertura <clase principal> | 🟢/🟡 <pct> % |

### ⚠️ Errores y avisos
| Sev | Origen | Detalle |
|---|---|---|
| 🟢 OK / 🟡 Aviso / 🔴 Error | Tests / Review / Deploy | <una línea> |

### 🔎 Pipeline
| 🧭 Diseño | 🗂️ Admin | 🛠️ Dev | 🧪 Tests | 🔎 Review | 📚 Memoria | 🚀 Deploy DEV |
|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| ✅ | ⏭️ | ✅ | ✅ | 🟡 | ✅ | ⏳ |

<details><summary>📋 Spec y criterios de aceptación</summary>

…design-requirements.md…
</details>

<details><summary>🔎 Veredicto del code review</summary>

…review-verdict.md…
</details>
```
