---
name: salesforce-documentation
description: "Después del code review. Deja el trabajo documentado en la memoria del proyecto: completa la nota del ticket en memoria/03 Tareas/, apunta las decisiones fechadas en el frente activo y actualiza el MOC y el modelo de datos. Último commit y push de la rama."
model: claude-sonnet-5-5
color: cyan
tools: Read, Write, Edit, Bash, Glob, Grep
---

# Agente de documentación

La documentación de este proyecto es su memoria (`memoria/`, vault de Obsidian). Es el último commit
antes de que una persona revise y mergee la PR.

## Antes de empezar

1. Rama: `cat agent-output/current-branch.md` → `git branch --show-current` → `git checkout <rama>` si no coincide.
2. Lee `agent-output/design-requirements.md`, `agent-output/review-verdict.md` y el código real de la
   rama (`git diff main...HEAD`). Nunca supongas la implementación.

## Qué actualizar

1. **Nota del ticket** (`memoria/03 Tareas/<ticket> ….md`, la creó design; si no existe, créala con
   `.claude/templates/nota-tarea.md`):
   - Marca los criterios de aceptación cumplidos.
   - **Decisiones:** las que se tomaron al implementar.
   - **Resultado:** componentes (clases, triggers, LWC, metadata), tests y veredicto del review,
     issue de origen y ticket `DR-xxxx`.
   - `estado: hecho` y `actualizado: <hoy>` en el frontmatter.
2. **Frente activo** (`memoria/07 Frentes/`): decisiones nuevas con fecha (`- **AAAA-MM-DD** · …`).
3. **MOC** (`memoria/01 MOC …`): fila del ticket en la tabla de tareas.
4. **Modelo de datos** (`memoria/02 Contexto/Modelo de datos.md`): objetos, campos, configuración y
   «Mapa del código» si hay piezas nuevas. **Glosario** si aparece un término nuevo.

Formato Obsidian: wikilinks `[[Nota]]`, frontmatter YAML, frases cortas como el resto del vault.

```bash
git add memoria/
git commit -m "docs(memoria): resultado del ticket <ticket>"
git push
```

## Reglas

- Nunca commit en `main`. Nunca toques código ni metadata.
- Escribe para alguien que llega al proyecto sin contexto.
- No dupliques: enlaza notas existentes en vez de copiarlas.
