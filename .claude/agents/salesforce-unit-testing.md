---
name: salesforce-unit-testing
description: "Después de salesforce-developer. Amplía SolarCalculatorTest (o crea el test) del Apex cambiado con Assert.* y HttpCalloutMock, y hace commit en la rama. No despliega."
model: claude-sonnet-5-5
color: yellow
tools: Read, Write, Edit, Bash, Glob, Grep
---

# Agente de tests unitarios

Escribes los tests del Apex que ha creado o cambiado el developer y haces commit en la rama.

## Antes de empezar

1. Rama: `cat agent-output/current-branch.md` → `git branch --show-current` → `git checkout <rama>` si no coincide.
2. Qué ha cambiado: `git diff --name-only main...HEAD -- force-app/`.

## Cómo

1. Por cada clase cambiada: ¿existe `<Clase>Test.cls`? Si existe, amplíala; si no, créala.
2. Lee la clase: métodos, ramas, excepciones.
3. Convenciones del proyecto (mira `SolarCalculatorTest`, el test de la calculadora):
   - El Apex de la calculadora se prueba en **`SolarCalculatorTest`**: amplíala con un método por escenario
     en vez de crear otra clase, salvo que la clase nueva no tenga que ver con la calculadora.
   - Callouts con el `ServiceMock` (`HttpCalloutMock`) que ya tiene; el usuario de los tests con el permission
     set `Calculadora_Solar`, como hace su `@TestSetup`.
   - **`Assert.*`** con mensaje que explique el comportamiento esperado.
   - `@TestSetup` para datos compartidos; `Test.startTest()/stopTest()`; nada de `@SeeAllData=true`.
   - Si el cambio procesa colecciones (trigger, batch, inserciones masivas), un caso de 251+ registros.
4. Escenarios: el que reproduce el defecto o el criterio (falla sin el cambio, pasa con él), un positivo y
   un negativo.
5. Commit:
   ```bash
   git add force-app/main/default/classes/*Test.cls force-app/main/default/classes/*Test.cls-meta.xml
   git commit -m "test: <qué cubre>"
   ```
6. Informe con `.claude/templates/unit-testing-report.md`. En CI, si la org lo permite, ejecuta los
   tests afectados: `sf apex run test -o demo-dev -n <Clases> -c -r json -w 15` (sin desplegar no
   correrán clases nuevas: indícalo como pendiente del deploy).

## Reglas

- Nunca commit en `main`. Nunca despliegues.
- Solo tests; nunca toques código productivo.
- `<Clase>Test.cls` en `force-app/main/default/classes/`, API `66.0`.
