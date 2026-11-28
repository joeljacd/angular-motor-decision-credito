# Tasks: Módulo de seguridad — usuarios y perfiles

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · Requiere la Fase A de [001-login](../001-login/tasks.md) (regla de estructura, T007).

Formato: `- [ ] Tnnn [P] [USn] Descripción con ruta`. Ruta base `src/app/`.

## Fase A — Estructura de cuatro archivos y pruebas (sin cambiar el comportamiento)

- [ ] T001 [US1] Separar `features/users/users-page.ts` en `.ts` + `.html` (+ `users-page.scss` existente) (FR-010).
- [ ] T002 [P] [US1] Separar `AddUserDialog` y `EditUserDialog` de `features/users/user-dialogs.ts` en `add-user-dialog.*` y `edit-user-dialog.*` (`.ts`, `.html`, `.scss`) (FR-010).
- [ ] T003 [P] [US3] Separar `features/profiles/profiles-page.ts` en `.ts` + `.html` y `ProfileFormDialog` de `profile-dialogs.ts` en `profile-form-dialog.*` (FR-010).
- [ ] T004 [US1] `users-page.spec.ts`: carga, filtro por texto sin tildes, filtro por perfil y estado, vacío, error con reintento, paginación, botones de cambio ocultos sin capacidad (FR-003, FR-006, SC-004).
- [ ] T005 [P] [US1] `add-user-dialog.spec.ts` y `edit-user-dialog.spec.ts`: validaciones, usuario inexistente en el directorio, guardado, cancelación.
- [ ] T006 [P] [US3] `profiles-page.spec.ts` y `profile-form-dialog.spec.ts`: filtros, código y nombre únicos, opciones marcadas, guardado.
- [ ] T007 [P] `core/state/users.store.spec.ts`, `profiles.store.spec.ts` y `features/profiles/permission-groups.spec.ts` (FR-011).
- [ ] T008 Aplicar la regla de estructura (`npm run lint:structure`) a `features/users` y `features/profiles`; cobertura ≥ 80 % (SC-001, SC-002).

**Punto de control A**: `npm run test:ci` y `npm run build` en verde; las pantallas se ven igual.

## Fase B — Modelo y contrato propuesto

- [ ] T010 [US2] Modelo: `UserStatus = 'pending' | 'active' | 'inactive'`; `Profile` con `options`, `actions`, `modules` y `roles` (`request`/`approve`/`audit`); códigos de estado traducidos por `i18n` (FR-002).
- [ ] T011 [P] `UsersApi`: `directory(username)`, `create` (pre-alta → `pending`), `update` (perfil, nombre, estado); `ProfilesApi` con roles; implementaciones simuladas (la pre-alta pasa a `active` al «primer ingreso»).
- [ ] T012 [P] `SecurityHistoryApi` y su simulador: quién, cuándo, antes y después, para cada cambio (FR-007).
- [ ] T013 Registrar en `docs/` el contrato propuesto y el requisito de estado `pending` para la spec de seguridad del backend.

## Fase C — Pantallas con las decisiones del equipo

- [ ] T020 [US2] «Usuarios»: estado **pendiente** con su etiqueta; confirmar y activar al primer ingreso (simulado); inactivar y reactivar desde la lista y desde el diálogo, también para quien ya tiene usuario en el AD (FR-013, FR-004).
- [ ] T021 [US2] Reglas: el propio usuario y el último administrador activo no se pueden inactivar; error del servicio deja la fila como estaba (FR-004).
- [ ] T022 [US2] Pre-alta: buscar en el directorio por usuario de red, mostrar nombre, correo y área, elegir perfil y crear (FR-013).
- [ ] T023 [US3] Formulario de perfil con **dos pestañas**: «Menú y acciones» (opciones, acciones, módulos) y «Roles del motor» (solicitar, aprobar, auditar); impide dejar al motor sin un perfil con «aprobar» (FR-005, FR-012).
- [ ] T024 [US3] Aviso al desactivar un perfil usado (cuántas personas) y confirmación; error de código/nombre repetido en el campo (FR-005).
- [ ] T025 [P] Historial de seguridad visible desde cada fila (último cambio) y enlace al historial (FR-007).
- [ ] T026 [P] Conflicto de edición (`rowVersion`): mostrar los datos actuales y reintentar.
- [ ] T027 Pruebas de las cuatro historias con el simulador y cobertura ≥ 80 % (SC-002, SC-004).

**Punto de control C**: SC-001 a SC-004 con prueba automática; `npm run test:ci` y `npm run build` en verde.
