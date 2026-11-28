---
name: "speckit-validar"
description: "Valida el ciclo spec-kit de la feature actual (spec, plan, tasks y constitución) con scripts/sdd/validar-spec antes de analizar o implementar."
argument-hint: "Opcional: carpeta de la feature (specs/NNN-nombre)"
compatibility: "Requiere scripts/sdd/validar-spec.sh o validar-spec.ps1 en el repositorio"
metadata:
  author: "motor-decision"
  source: "scripts/sdd/validar-spec"
user-invocable: true
disable-model-invocation: false
---

## Entrada

```text
$ARGUMENTS
```

## Pasos

1. Desde la raíz del repositorio, ejecuta el validador (pasa `$ARGUMENTS` como carpeta si viene; si no, el
   script detecta la feature por la rama `NNN-nombre`):
   - Windows / PowerShell 7: `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/sdd/validar-spec.ps1 $ARGUMENTS`
   - Linux, macOS o Git Bash: `bash scripts/sdd/validar-spec.sh $ARGUMENTS`
   Usa el que exista en el sistema (prueba `pwsh` primero en Windows).
2. Lee `specs/NNN-nombre/validacion.md` que genera el script.
3. Reporta en español: cantidad de PASS / WARN / FAIL y la tabla solo con los WARN y FAIL (id, texto, detalle).
4. Si el código de salida es **1** (hay FAIL):
   - Di claramente **"Validación con FAIL: no continuar"**.
   - Si este skill se ejecutó como hook obligatorio de otro comando (`/speckit-implement`, `/speckit-analyze`),
     ese comando **debe detenerse** y no seguir con su trabajo hasta que se corrijan los FAIL.
   - Propón la corrección de cada FAIL (archivo y sección), sin aplicarla salvo que el usuario lo pida.
5. Si el código de salida es **0**: di "Validación sin FAIL" y lista los WARN como recomendaciones.
6. No modifiques ningún archivo en este skill.
