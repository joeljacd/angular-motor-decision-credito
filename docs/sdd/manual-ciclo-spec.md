# Manual del ciclo de una spec — Portal del Motor de Decisión (frontend)

Cómo se trabaja una funcionalidad de principio a fin con **spec-kit v1.4.1**: de la idea a la spec, el plan, las tareas, la validación del ciclo, la implementación y el merge request. Es el mismo ciclo del backend
(`ba-motor-credito-backend/docs/sdd/manual-ciclo-spec.md`) con las reglas del portal. Las reglas de fondo están en `.specify/memory/constitution.md` (P-I…P-X).

## 1. Requisitos

| Herramienta | Para qué | Comprobar |
|---|---|---|
| Node.js 22 o superior y npm 10 | compilar y probar | `node --version` · `npm --version` |
| `npm install` | dependencias | `npm run build` |
| `uv` (con `uvx`) | spec-kit (solo para reinstalar o actualizar) | `uv --version` |
| Claude Code o Cursor | agente con los skills `/speckit-*` | los skills están en `.claude/skills/` y `.cursor/skills/` |

Spec-kit está instalado en el repositorio (`.specify/`, skills, scripts). Para reinstalarlo o refrescarlo:

```bash
uvx --from "git+https://github.com/github/spec-kit.git@v1.4.1" specify init --here --force --non-interactive --integration claude --script sh
uvx --from "git+https://github.com/github/spec-kit.git@v1.4.1" specify integration install cursor-agent --script ps
```

Después de refrescar, vuelve a revisar `.specify/extensions.yml`, `.specify/memory/constitution.md` y `scripts/sdd/` (el refresco no debe pisar los del proyecto; si lo hace, restáuralos con `git checkout`).

## 2. Los pasos

```text
brief ─► /speckit-specify ─► /speckit-clarify ─► /speckit-plan ─► /speckit-tasks ─► validar-spec ─► /speckit-analyze ─► /speckit-implement ─► validar-spec --codigo ─► MR a main
```

1. **Spec** (`/speckit-specify`): qué y por qué, sin tecnología. Historias con prioridad, escenarios, requisitos `FR-###`, criterios `SC-###` y suposiciones. Carpeta `specs/NNN-nombre/`.
2. **Clarificar** (`/speckit-clarify`): hasta 5 preguntas; las respuestas quedan en la sección *Clarifications* de la spec. Las de negocio las responde el arquitecto o el equipo.
3. **Plan** (`/speckit-plan`): cómo se hace. Debe traer la tabla **Constitution Check** con una fila por principio **P-I … P-X** y, si algo no se cumple, su justificación en *Complexity Tracking*.
4. **Tareas** (`/speckit-tasks`): `- [ ] T001 [P] [US1] Descripción en ruta/del/archivo.ts`, de a lo sumo 4 horas, cada una con su prueba. El hook ejecuta el validador al terminar.
5. **Validar el ciclo**: `bash scripts/sdd/validar-spec.sh specs/NNN-nombre` (o `.ps1` en Windows). Deja `specs/NNN-nombre/validacion.md`. **Sin FAIL no se implementa.**
6. **Analizar** (`/speckit-analyze`): consistencia entre spec, plan y tareas; no modifica archivos.
7. **Implementar** (`/speckit-implement`): tarea por tarea, marcando `[x]`. Cada archivo `.ts` lleva su línea `Origen:` y cada commit sus trailers.
8. **Validar el código**: `bash scripts/sdd/validar-spec.sh specs/NNN-nombre --codigo` compara contra `main` y exige la línea `Origen:` en cada `.ts` cambiado (X1) y los trailers en los commits (X2).
9. **Merge request hacia `main`** con el pipeline en verde y la revisión de otra persona.

## 3. Estructura de una feature

```text
specs/NNN-nombre/
├── spec.md            qué y por qué (sin tecnología)
├── plan.md            cómo: contexto técnico, estructura, decisiones, Constitution Check
├── tasks.md           tareas por fase y por historia
├── research.md · data-model.md · quickstart.md · contracts/   (si la feature los necesita)
├── checklists/        listas de calidad de /speckit-checklist
└── validacion.md      lo genera el validador (no se edita a mano)
```

## 4. Trazabilidad en el código (P-I)

```ts
import { Component } from '@angular/core';

// Origen: specs/001-login/spec.md (FR-004, FR-010) · tasks.md (T001, T003)
```

Si el archivo ya tiene líneas `Origen:`, **agrega** la tuya. Para ver qué nació de una spec: `git grep -n "specs/001-login"`.

Commits (idioma: español):

```text
feat(login): separa la plantilla del login en su propio archivo

Spec: 001-login
Task: T001
```

## 5. Componentes en cuatro archivos (P-II)

`nombre.ts` · `nombre.html` · `nombre.scss` · `nombre.spec.ts`. Sin plantilla ni estilos en línea. `npm run lint:structure` falla si falta alguno en las carpetas migradas
(`tools/check-component-files.mjs`, lista `STRUCTURE_DIRS`); al migrar una carpeta se agrega a esa lista.

## 6. Ramas y merge request

| Trabajo | Rama | Va hacia |
|---|---|---|
| Feature con spec | `feat/NNN-nombre` (o `NNN-nombre`) | `main` |
| Trabajo sin spec (docs, herramientas) | `000-descripcion` | `main` |

Si una rama agrupa varias specs (como `feat/001-login-seguridad` con la 001 y la 002), pasa la carpeta al validador: `validar-spec.sh specs/002-modulo-seguridad`.

Plantilla del MR: qué cambia y por qué (spec y tareas), cómo se probó, y la lista de control:

- [ ] `npm run lint:structure`, `npm run test:ci` y `npm run build` en verde
- [ ] `validar-spec --codigo` sin FAIL
- [ ] Textos por `i18n`, sin cadenas sueltas
- [ ] Sin tokens ni datos personales en logs
- [ ] Contrato del backend respetado (o marcado como propuesto)

## 7. Qué revisa el validador

| ID | Revisa | Si falla |
|---|---|---|
| G1 | La rama coincide con la feature | WARN |
| S1–S7 | `spec.md` existe, sin dudas abiertas ni plantilla, con *Clarifications*, FR/US/SC y sin detalles técnicos | FAIL / WARN |
| P1–P6 | `plan.md` sin plantilla; **Constitution Check con P-I…P-X**; `research`, `data-model`, `quickstart`, `contracts/` | FAIL / WARN |
| T1–T6 | `tasks.md` con formato, rutas, tareas de pruebas y todas las historias | FAIL / WARN |
| C1 | Checklists completos | WARN |
| X1–X2 | (`--codigo`) línea `Origen:` en cada `.ts` cambiado y trailers `Spec:`/`Task:` | FAIL / WARN |

## 8. Problemas frecuentes

| Síntoma | Causa y arreglo |
|---|---|
| `No se encontró la carpeta de la feature` | La rama no es `NNN-…`: pasa la ruta, `validar-spec.sh specs/NNN-nombre` |
| X1 marca archivos que no tocaste | Tu rama no parte de `main` actualizado: `git fetch; git rebase origin/main` |
| `npm run lint:structure` falla | Falta `.html`, `.scss` o `.spec.ts` de un componente, o quedó plantilla en línea: sepáralo (ver sección 5) |
| El refresco de spec-kit cambió la constitución o el validador | `git checkout -- .specify/memory/constitution.md scripts/sdd .specify/extensions.yml` |
