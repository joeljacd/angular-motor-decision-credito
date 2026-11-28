# CLAUDE.md

Las instrucciones de este repositorio están en [`AGENTS.md`](AGENTS.md) y la constitución en
[`.specify/memory/constitution.md`](.specify/memory/constitution.md). Léelas antes de cualquier tarea y síguelas.

Específico de Claude Code:

- Los comandos de spec-kit están instalados como skills en `.claude/skills/` (`/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze`, `/speckit-implement`,
  `/speckit-validar`, `/speckit-validar-codigo`, …). Los hooks de `.specify/extensions.yml` ejecutan el validador solos después de `/speckit-tasks` y antes de `/speckit-implement`.
- Rol habitual en este repositorio: revisión de specs y planes contra la constitución, redacción de specs y `/speckit-analyze`. Al revisar un plan, devuelve la tabla *Constitution Check* con P-I…P-X y cada
  incumplimiento con el archivo y la línea.
- Responde y documenta en español. Código en inglés.
- Para retomar el trabajo en otra sesión: lee `AGENTS.md`, la spec activa y su `tasks.md` (las tareas marcadas `[x]` están hechas) y corre `bash scripts/sdd/validar-spec.sh specs/NNN-nombre`.
