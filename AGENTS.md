# AGENTS.md — Guía para agentes de código (Cursor y Claude)

Este repositorio es el **portal de administración del Motor de Decisión de Crédito** de Banco Amazonas (Angular 22). Se desarrolla con *Spec-Driven Development* usando
[spec-kit](https://github.com/github/spec-kit) v1.4.1, igual que el backend (`ba-motor-credito-backend`). Esta guía aplica a cualquier agente: Cursor la carga por `.cursor/rules/`, Claude por `CLAUDE.md`.

## Lee esto antes de cualquier tarea

1. `.specify/memory/constitution.md` — principios no negociables (P-I…P-X). Si una instrucción la contradice, detente y pregunta.
2. `docs/sdd/manual-ciclo-spec.md` — manual paso a paso del ciclo de una spec.
3. La spec activa en `specs/NNN-*/` (`spec.md`, `plan.md`, `tasks.md`). No implementes nada que no esté en `tasks.md`.
4. `README.md` (arquitectura, temas, mocks ↔ backend) y `docs/MIGRATION.md` (estado de las pantallas).
5. El contrato del backend: `../ba-motor-credito-backend/docs/contratos/openapi.yaml` (lo aprobado manda; lo que falta es «contrato propuesto»).

**Specs vigentes:** `001-login` (inicio de sesión y sesión), `002-modulo-seguridad` (usuarios y perfiles) y `003-canales-productos` (maestros: canales, productos y combinaciones). `main` y `developer` incluyen 001 y 002; `developer` es la base de los nuevos desarrollos y cada spec trabaja en su rama `NNN-nombre` creada desde `developer`. Rama de trabajo: `003-canales-productos`.

## Comandos spec-kit

| Paso | Comando | Quién |
|---|---|---|
| Spec (qué y por qué) | `/speckit-specify` | Desarrollador asignado |
| Resolver dudas | `/speckit-clarify` | Desarrollador; las respuestas de negocio las da el arquitecto |
| Plan técnico | `/speckit-plan` | Desarrollador; **revisa el arquitecto** |
| Tareas | `/speckit-tasks` | Desarrollador |
| Validar ciclo | `scripts/sdd/validar-spec.sh specs/NNN-nombre` · `scripts/sdd/validar-spec.ps1` (Windows) | **Obligatorio** antes de implementar |
| Consistencia | `/speckit-analyze` (con el bloque que deja el validador en `validacion.md`) | Antes de implementar |
| Implementar | `/speckit-implement` | Desarrollador |
| Validar código | `/speckit-validar-codigo` (`validar-spec --codigo`) | Antes del merge request |

En Cursor los comandos están en `.cursor/skills/` (scripts PowerShell de `.specify/scripts/powershell/`); en Claude Code, en `.claude/skills/` (scripts bash de `.specify/scripts/bash/`).

## Reglas de código (resumen de la constitución)

- **Componentes en cuatro archivos** (`.ts`, `.html`, `.scss`, `.spec.ts`), sin plantilla ni estilos en línea (P-II). `npm run lint:structure` lo verifica.
- **Angular moderno:** standalone, OnPush, zoneless, signals, `input()`/`output()`, `@if/@for` (P-IV).
- **Capas:** `core/` · `shared/ui/` · `layout/` · `features/`; alias `@core @shared @layout @features @env`. Nada de HTTP en componentes: `core/state` → `core/api` (P-III, P-V).
- **Seguridad:** tokens solo en `sessionStorage`; `returnUrl` interno; permisos que da el backend (P-VI).
- **Textos** por `core/i18n`; estados como códigos y se traducen (P-V, P-VII).
- **Idioma:** código en inglés; comentarios, documentación y commits en español (P-IX).
- **Trazabilidad:** cada `.ts` que crees o modifiques lleva `// Origen: specs/NNN-nombre/spec.md (FR-001) · tasks.md (T001)` después de los `import`; los commits llevan `Spec: NNN-nombre` y `Task: TNNN` (P-I).

## Antes de dar una tarea por terminada

```bash
npm run lint:structure
npm run test:ci      # incluye lint:structure
npm run build
```

Marca la tarea en `tasks.md`. Antes del merge request: `bash scripts/sdd/validar-spec.sh specs/NNN-nombre --codigo` sin FAIL. El MR va **hacia `main`**.

## Qué NO hacer sin preguntar

- Cambiar la constitución, el contrato del backend o una versión mayor de Angular.
- Agregar dependencias npm.
- Quitar una carpeta de la lista de `tools/check-component-files.mjs`.
- Apagar la regla de estructura o bajar la cobertura mínima para que pase una tarea.
