---
name: "speckit-validar-codigo"
description: "Valida la trazabilidad del código implementado (línea Origen y trailers Spec/Task) además del ciclo de la spec, antes de abrir el merge request."
argument-hint: "Opcional: rama base (por defecto main)"
compatibility: "Requiere scripts/sdd/validar-spec.sh o validar-spec.ps1 en el repositorio"
metadata:
  author: "motor-decision"
  source: "scripts/sdd/validar-spec --codigo"
user-invocable: true
disable-model-invocation: false
---

## Entrada

```text
$ARGUMENTS
```

## Pasos

1. Base = `$ARGUMENTS` si viene, si no `main`. Ejecuta `git fetch origin <base>` y luego, desde la raíz:
   - Windows / PowerShell 7: `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/sdd/validar-spec.ps1 -Codigo -Base <base>`
   - Linux, macOS o Git Bash: `bash scripts/sdd/validar-spec.sh --codigo --base <base>`
2. Lee `specs/NNN-nombre/validacion.md`.
3. Reporta en español PASS / WARN / FAIL y la tabla de WARN y FAIL. Para X1 lista los archivos sin línea
   `// Origen:`; para X2 los commits sin trailers `Spec:` / `Task:`.
4. Si hay FAIL: "Validación de código con FAIL: no abrir el merge request". Propón la corrección (agregar la
   línea `Origen:` con la spec y tareas correctas según `tasks.md`; para trailers, `git commit --amend` o un
   commit de corrección), sin aplicarla salvo que el usuario lo pida.
5. Sin FAIL: "Listo para merge request hacia main".
6. No modifiques archivos ni hagas push en este skill.
