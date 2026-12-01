# Tasks: Módulo de seguridad — usuarios y perfiles

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Datos**: [data-model.md](data-model.md) · **Contrato propuesto**: [contracts/security-api.md](contracts/security-api.md) · **Decisiones**: [research.md](research.md)

Rehecho el 2026-11-28 tras `/speckit-clarify` y `/speckit-plan`. Requiere la regla de estructura de [001-login](../001-login/tasks.md) (T007, hecha). El mensaje de ingreso sin pre-alta en el login es la tarea
**T022 de 001** (decisión del equipo: va en 001).

Formato: `- [ ] Tnnn [P] [USn] Descripción con ruta`. `[P]` = se puede hacer en paralelo (archivos distintos, sin dependencias pendientes). Ruta base `src/app/`. Las pruebas son obligatorias (FR-010, FR-011, P-VIII).
Cada `.ts` creado o modificado lleva `// Origen: specs/002-modulo-seguridad/spec.md (FR-…) · tasks.md (T…)` después de los `import`; si ya tiene línea de 001, se agrega la de 002 sin borrarla (P-I).

## Fase 1 — Preparación

- [X] T001 Registrar el contrato propuesto y los requisitos para el backend (estado `PENDING`, perfil nullable, pre-alta, `members`, historial, códigos `BA-SEC-*`, rechazo del ingreso sin pre-alta) en `docs/contratos-propuestos/seguridad.md`, enlazando `specs/002-modulo-seguridad/contracts/security-api.md` (P-V).
- [X] T002 [P] Agregar las claves i18n de seguridad en `core/i18n/es.ts` y `core/i18n/en.ts`: estados `user.status.pending|active|inactive` y `profile.status.active|inactive`, roles del motor, `cap.security.admin`, pestañas «Usuarios/Perfiles/Historial», tipos de cambio del historial (`created`, `status`, `options`, `roles`, `members`, `data`), motivos de las reglas y errores `BA-SEC-SELF`, `BA-SEC-ALREADY-ENROLLED`, `BA-SEC-LAST-ADMIN`, `BA-SEC-LAST-APPROVER`, `BA-SEC-DUPLICATE`, conflicto `409` y «no existe en el directorio» / «ya tiene alta» (FR-002, FR-008, FR-009).

## Fase 2 — Base (bloquea todas las historias)

- [X] T003 Modelo en `core/auth/auth.models.ts`: `UserStatus = 'pending' | 'active' | 'inactive'`; `User.profile: number | null` («uno o ninguno; sin perfil = sin acceso»), `User.lastAccess: string | null`, `User.rowVersion`; `EngineRole = 'request' | 'approve' | 'audit'`; `Profile` con `options: OptionKey[]`, `roles: EngineRole[]` («`roles` ⊆ {`request`, `approve`, `audit`}»), `members: string[]` y `rowVersion` (reemplaza `opts`); `MeInfo.canAdminSecurity` (FR-002, FR-012, FR-015; research R-02).
- [X] T004 Permisos en `core/auth/permissions.ts`: `CAPABILITY_KEYS = ['cap.security.admin']`; `cap.request`/`cap.approve` dejan de ser `OptionKey` (pasan a `EngineRole`) (FR-006; R-02, R-03).
- [X] T005 Mover el catálogo de `features/profiles/permission-groups.ts` a `core/auth/permission-catalog.ts` como `PermissionModule { id, title, options[], actions[] }` (sin el grupo «Capacidades»; `cap.security.admin` como acción del módulo «Seguridad») y su prueba `core/auth/permission-catalog.spec.ts`: cada opción existe en `SCREEN_KEYS`, cada acción en `CAPABILITY_KEYS`, sin duplicados y en sincronía con `layout/nav.config.ts` (FR-015; R-04).
- [X] T006 `core/auth/me.ts`: `opts` = `profile.options` solo si usuario `active` y perfil `active`; `canRequest/canApprove/canAudit` desde `profile.roles` (ya no desde `history`/`integrity`); `canAdminSecurity` = `opts` incluye `cap.security.admin`; prueba `core/auth/me.spec.ts` con usuario pendiente, inactivo, sin perfil, perfil inactivo y cada rol (FR-006; R-02, R-10).
- [X] T007 Ajustar a T003–T006, solo para mantener la compilación en verde (T018 y T031 reemplazan después las páginas), los usos existentes de `opts`, `cap.request`, `cap.approve` y `capabilitiesOf` en `core/auth/auth.service.ts`, `core/api/mock/mock-data.ts`, `shared/pipes/roles-label.pipe.ts` y `features/profiles/profiles-page.ts`, y comprobar que `core/auth/auth.guards.spec.ts` y `features/auth/login/login-page.spec.ts` de 001 siguen en verde.
- [X] T008 Contratos en `core/api/users.api.ts` (`list`, `lookupDirectory` → `404` no está en el AD / `422` `BA-SEC-ALREADY-ENROLLED` ya tiene alta, `create({ username })` → `pending` y `profile: null`, `update(username, { status?, jobTitle?, rowVersion })`; sin cambio de perfil) y `core/api/profiles.api.ts` (`list`, `create`, `update` → `{ profile, moved[], removed[] }`, `setStatus(id, status, rowVersion)`), según `contracts/security-api.md` (FR-001, FR-013, FR-015; R-05, R-07).
- [X] T009 [P] Nueva API abstracta `core/api/security-history.api.ts`: `SecurityChange { id, at, by, entity: 'user' | 'profile', key, type, before, after }`, `SecurityHistoryFilter { entity, key?, from?, to? (yyyy-MM-dd), page, size }` y `history(filter)` → `{ items, total }` (FR-016; R-09).
- [X] T010 Simulador en `core/api/mock/mock-security.ts` con su prueba `core/api/mock/mock-security.spec.ts`: directorio simulado (`amolina` existe, `nadie` → `404`), pre-alta `pending` sin perfil, reactivar → `active` si `lastAccess ≠ null` y `pending` si nunca entró, `members` que mueve personas entre perfiles y deja sin perfil a quien se quita, reglas `BA-SEC-SELF` / `BA-SEC-LAST-ADMIN` / `BA-SEC-LAST-APPROVER` / `BA-SEC-DUPLICATE` (`422` con `details[].field`), `409` por `rowVersion`, y un registro de historial por cada cambio (FR-004, FR-007, FR-012, FR-013, FR-015; data-model «Reglas»).
- [X] T011 [P] `MockSecurityHistoryApi` en `core/api/mock/mock-security.ts` (filtra por `entity`, `key` y fechas; pagina) y `HttpSecurityHistoryApi` en `core/api/http/http-audit-security.ts`; registrar en `core/api/api.providers.ts` según `environment.useMocks` (FR-001, FR-016).
- [X] T012 [P] Lectura común de errores en `core/api/api-error.ts` (`readApiError`: `status`, `code` y `fields` de `MockApiError` o de `HttpErrorResponse`) y adaptadores HTTP en `core/api/http/http-audit-security.ts` para el contrato de T008 (rutas `/security/users`, `/security/directory/{username}`, `/security/profiles`): mapear `PENDING|ACTIVE|INACTIVE` ↔ `pending|active|inactive` y errores `BA-SEC-*` a código; prueba `core/api/http/http-audit-security.spec.ts` con `HttpTestingController` (FR-001, FR-002, FR-008).
- [X] T013 Reglas puras en `core/state/security-rules.ts` (`canDeactivateUser`, `canRemoveMember`, `canDeactivateProfile`, `leavesEngineWithoutApprover`, `countActiveAdmins`; administrador = «persona `active` con perfil `active` que tiene `cap.security.admin`») y su prueba `core/state/security-rules.spec.ts` con cada caso de la tabla «Reglas» de data-model (FR-004, FR-012, FR-015; R-08).
- [X] T014 [P] Store `core/state/security-history.store.ts` (signals: filtro, carga, error, página) y su prueba `core/state/security-history.store.spec.ts`: carga, vacío, error con reintento, cambio de filtro y de página (FR-016, FR-011).
- [X] T015 [P] Componente de kit `shared/ui/data/change-log/change-log.ts`, `.html`, `.scss` y `.spec.ts` (`ui-change-log`): entradas `items`, `total`, `loading`, `error`; salidas `filterChange` (desde/hasta) y `pageChange`; tabla con quién, cuándo, tipo, antes y después; estados de carga (`aria-live`), vacío y error con «reintentar»; textos por i18n; sin conocimiento de seguridad; exportarlo en `shared/ui/index.ts` (FR-016, P-II, P-VII).

**Punto de control 2**: `npm run test:ci` y `npm run build` en verde, incluidas las pruebas de guards y login de 001.

## Fase 3 — Historia 1: Ver y buscar usuarios (P1) 🎯 MVP

**Objetivo**: un administrador o un usuario de consulta ve la lista de personas, la filtra y consulta su historial.
**Prueba independiente**: con 30 usuarios simulados, buscar sin tildes, filtrar por perfil y estado (incluido `pendiente`), paginar, limpiar, forzar error y reintentar, y abrir la pestaña «Historial».

- [X] T016 [US1] Store `core/state/users.store.ts`: carga, error, filtros (texto sin tildes ni mayúsculas, perfil incluyendo «sin perfil», estado `pending|active|inactive`), paginación en cliente hasta 500 (la del servicio queda fuera de alcance), totales por estado; prueba `core/state/users.store.spec.ts` (FR-003, FR-011, SC-003).
- [X] T017 [P] [US1] Componente `features/users/users-table.ts`, `.html`, `.scss` y `.spec.ts`: columnas usuario, nombre, perfil (o «sin perfil»), estado con `tag` traducido, último acceso (o «—»); salidas `edit` y `toggleStatus`; acciones visibles solo con la entrada `canAdmin` y deshabilitadas con su motivo según `security-rules` (FR-002, FR-004, FR-006).
- [X] T018 [US1] Página `features/users/users-page.ts`, `.html`, `.scss` y `.spec.ts` (reemplaza la actual): pestañas «Usuarios» e «Historial»; filtros, contador, totales (pendientes, activos, inactivos), carga, vacío con «limpiar filtros», error con «reintentar» sin datos viejos; botones de cambio solo con `canAdminSecurity`; la pestaña «Historial» usa `ui-change-log` con `SecurityHistoryStore` (`entity: 'user'`) y filtro por persona (FR-003, FR-006, FR-016).
- [X] T019 [US1] Prueba de ruta en `core/auth/auth.guards.spec.ts`: sin la opción `users` la ruta `/users` manda a «sin permiso»; con `users` pero sin `cap.security.admin`, `users-page.spec.ts` comprueba que no aparece ningún botón de cambio (US1-5, SC-004).

**Punto de control US1**: `npm run test:ci` y `npm run build` en verde; quickstart pasos 1, 7 (pestaña de Usuarios) y 8.

## Fase 4 — Historia 2: Crear, editar y cambiar el estado de una persona (P1)

**Objetivo**: pre-alta desde el directorio y edición con estado; inactivar y reactivar con las reglas.
**Prueba independiente**: dar de alta a `amolina` (queda pendiente y sin perfil), inactivar y reactivar (vuelve a pendiente), intentar inactivarse a sí mismo y al último administrador, y simular un error y un conflicto.

- [X] T020 [P] [US2] Diálogo `features/users/add-user-dialog.ts`, `.html`, `.scss` y `.spec.ts`: buscar por usuario de red (normalizado), mostrar nombre, correo y área, «no existe en el directorio» (`404`), «ya tiene alta» (`422` `BA-SEC-ALREADY-ENROLLED`), crear → `pending` sin perfil; sin selector de perfil (FR-013).
- [X] T021 [P] [US2] Diálogo `features/users/edit-user-dialog.ts`, `.html`, `.scss` y `.spec.ts`: edita **cargo** (`jobTitle`) y **estado**; nombre y correo (vienen del AD) y perfil en solo lectura, este último con el texto «se asigna en Perfiles»; conflicto `409` muestra los datos actuales y permite reintentar (FR-013, FR-008).
- [X] T022 [US2] Acciones en `core/state/users.store.ts` (`create`, `update`, `setStatus`) que aplican solo la respuesta del servicio (sin cambio local previo), recalculan totales y muestran el error traducido sin tocar la fila; pruebas en `core/state/users.store.spec.ts` (alta, cambio de estado, regla, error y conflicto) (FR-004, FR-007, FR-011).
- [X] T023 [US2] Conectar en `features/users/users-page.ts` y `.html`: «Agregar usuario», editar desde la fila, inactivar/reactivar con confirmación (`shared/ui/modal/confirm-dialog.ts`), aviso (`toast`) y contador actualizado; pruebas en `features/users/users-page.spec.ts` para propio usuario y último administrador deshabilitados con su motivo (US2-1…US2-5, FR-004).
- [X] T024 [US2] Eliminar `features/users/user-dialogs.ts` cuando T020 y T021 lo reemplacen y quitar sus importaciones (FR-010).
- [X] T025 [US2] Agregar `src/app/features/users` a `STRUCTURE_DIRS` en `tools/check-component-files.mjs` y pasar `npm run lint:structure` (SC-001).

**Punto de control US2**: `npm run test:ci` y `npm run build` en verde; quickstart pasos 1–3 y 8.

## Fase 5 — Historia 3: Perfiles con módulos, roles y personas (P2)

**Objetivo**: crear y editar perfiles con todos los módulos, sus opciones y acciones, los roles del motor y la asignación de personas con casilla; desactivar con reglas; consultar su historial.
**Prueba independiente**: crear un perfil, marcar módulos, roles y personas (una que ya tenía otro perfil), guardar y ver el resumen; desactivar uno con personas; intentar cada regla; abrir «Historial».

- [X] T026 [US3] Store `core/state/profiles.store.ts`: carga, error, filtros por código, nombre, módulo y estado; `create`, `update` (con `members`; tras guardar recarga `UsersStore`), `setStatus`, aplicando solo la respuesta del servicio (sin cambio local previo, FR-007); errores `BA-SEC-DUPLICATE` al campo, reglas y `409`; prueba `core/state/profiles.store.spec.ts` (FR-005, FR-011, FR-015).
- [X] T027 [P] [US3] Componente `features/profiles/profile-modules-picker.ts`, `.html`, `.scss` y `.spec.ts`: todos los módulos de `core/auth/permission-catalog.ts` con sus opciones y acciones como casillas con etiqueta; marcar o desmarcar todo el módulo; valor como `OptionKey[]`; aviso «sin acceso» si no hay ninguna opción (FR-015, Edge Cases).
- [X] T028 [P] [US3] Componente `features/profiles/profile-roles-picker.ts`, `.html`, `.scss` y `.spec.ts`: solicitar, aprobar y auditar como casillas; deshabilita quitar «aprobar» con el motivo cuando `leavesEngineWithoutApprover` (FR-012, US3-6).
- [X] T029 [P] [US3] Componente `features/profiles/profile-members-picker.ts`, `.html`, `.scss` y `.spec.ts`: lista de usuarios con casilla y búsqueda sin tildes; muestra el perfil actual de quien ya tiene otro y avisa cuál pierde; no deja quitarse a sí mismo ni al último administrador (`canRemoveMember`) (FR-015, US3-7, US3-8).
- [X] T030 [US3] Diálogo `features/profiles/profile-form-dialog.ts`, `.html`, `.scss` y `.spec.ts`: formulario reactivo tipado con código, nombre y descripción, y las secciones de T027–T029; antes de guardar, resumen «se agregan N, se quitan M, cambian de perfil K (y de cuál)» con confirmación; errores en el campo; conflicto `409` (FR-005, FR-008, FR-015, US3-2, US3-4).
- [X] T031 [US3] Página `features/profiles/profiles-page.ts`, `.html`, `.scss` y `.spec.ts` (reemplaza la actual): pestañas «Perfiles» e «Historial»; lista con filtros, módulos y roles resumidos y número de personas; crear y editar solo con `canAdminSecurity`; desactivar con aviso «afecta a N personas, siguen asignadas sin acceso» y rechazo con motivo si deja sin administrador o sin aprobador; la pestaña «Historial» usa `ui-change-log` con `entity: 'profile'` y filtro por perfil (FR-005, FR-006, FR-016, US3-1, US3-3, US3-5).
- [X] T032 [US3] Eliminar `features/profiles/profile-dialogs.ts` y `features/profiles/permission-groups.ts` (ya movido en T005) y quitar sus importaciones (FR-010; R-04).
- [X] T033 [US3] Agregar `src/app/features/profiles` y `src/app/shared/ui/data/change-log` a `STRUCTURE_DIRS` en `tools/check-component-files.mjs` y pasar `npm run lint:structure` (SC-001).

**Punto de control US3**: `npm run test:ci` y `npm run build` en verde; quickstart pasos 4–7.

## Fase 6 — Cierre

- [X] T034 Pruebas por botón de SC-004 en `features/users/users-page.spec.ts` y `features/profiles/profiles-page.spec.ts`: con sesión sin `cap.security.admin` ningún botón de cambio existe (alta, editar, estado, crear, editar y desactivar perfil).
- [X] T035 Prueba determinista en `core/state/users.store.spec.ts` con 500 usuarios: el filtro por usuario, nombre (sin tildes) y estado devuelve exactamente las coincidencias, se recalcula por `computed` sin llamar de nuevo al servicio y no mide tiempo real (P-VIII). El «menos de 10 segundos» de SC-003 se verifica a mano con el paso 1 de `quickstart.md` (SC-003).
- [X] T036 Cobertura de líneas ≥ 80 % en `features/users`, `features/profiles`, `core/state` (stores y reglas de seguridad) y `shared/ui/data/change-log` con `npm run test:ci` (SC-002).
- [X] T037 Revisar textos sueltos y accesibilidad en las plantillas de `features/users/*.html`, `features/profiles/*.html` y `shared/ui/data/change-log/change-log.html`: etiquetas en casillas, foco visible, pestañas y tablas por teclado, `aria-live` en avisos (FR-009, P-VII).
- [X] T038 Actualizar el estado de Usuarios y Perfiles en `docs/MIGRATION.md` y correr `bash scripts/sdd/validar-spec.sh specs/002-modulo-seguridad --codigo` sin FAIL antes del MR (P-X).

## Fase 7 — Conexión con el servicio real del backend (spec 009, `admin.openapi.yaml` 1.5.0)

Contrato vigente: [contracts/security-api.md](contracts/security-api.md) (research R-12). **Depende de T023 de 001** (base `adminApiBaseUrl`).

- [X] T039 [US2] Pre-alta con usuario y correo, sin directorio (FR-013, US2-6, US2-7): en `core/api/users.api.ts` quitar `lookupDirectory` y `DirectoryUser` y cambiar a `create(username, email)`; en `core/api/mock/mock-security.ts` quitar el directorio simulado y responder `409` `BA-SEC-ALREADY-ENROLLED` a la pre-alta repetida (crea `pending`, `profile: null`, `name` vacío); `core/state/users.store.ts` `create(username, email)`; diálogo `features/users/add-user-dialog.ts`, `.html`, `.scss` y `.spec.ts` con usuario de red («obligatorio», ≤ 128) y correo («obligatorio», formato válido, ≤ 256), sin botón de búsqueda, y «ya tiene alta» en el campo usuario; `users-table` y `edit-user-dialog` muestran el usuario de red cuando falta el nombre; claves i18n en `core/i18n/es.ts`/`en.ts` (correo obligatorio, correo no válido; quitar «no existe en el directorio»); pruebas de cada rama en los `.spec.ts` tocados.
- [X] T040 Adaptador HTTP en `core/api/http/http-audit-security.ts` contra `{adminApiBaseUrl}/security/*` (FR-001): desenvolver `{ success, data, error, meta }`; mapear `fullName` → `name` (usuario de red si es `null`), `profile {id, code, name}` → `profile` (id), estados en mayúsculas ↔ minúsculas; `POST /security/users` con `{username, email}`; `moved[].userName`/`fromProfile.id` → `ProfileSaveResult.moved`; historial con `pageSize` (no `size`) y `action`/`label` → `type`/sujeto; `core/api/api-error.ts` lee `error.code` y `error.details[].field` de la envoltura. Prueba `http-audit-security.spec.ts` con `HttpTestingController` por operación (ruta, método, cuerpo y mapeo).
- [X] T041 Errores del servicio real (FR-008): el interceptor de errores (`core/http/http.interceptors.ts`) **no** abre el diálogo global de conflicto cuando el `409` trae `BA-SEC-ALREADY-ENROLLED` (sí con el `409` de versión); `errorMessageKey` y las claves i18n cubren `BA-SEC-UNKNOWN-OPTION`, `BA-SEC-UNKNOWN-ROLE`, `BA-CRE-1201` (en el campo por `details[].field`) y `BA-CRE-5002` (cambios bloqueados); pruebas en `core/http/http.interceptors.spec.ts` y `core/api/api-error` (spec).
- [X] T042 [P] [US3] Catálogo alineado con el backend (12 claves: `home`, `flows`, `requests`, `m-channels`, `m-actions`, `m-parameters`, `m-catalogs`, `history`, `integrity`, `users`, `profiles`, `cap.security.admin`): quitar `m-roles` de `core/auth/permission-catalog.ts` y de los perfiles de `core/api/mock/mock-data.ts`; la prueba `permission-catalog.spec.ts` comprueba exactamente esas 12 claves (FR-015). La pantalla `/masters/roles` y su entrada de menú quedan fuera de esta spec.
- [X] T043 Documentación: `docs/contratos-propuestos/seguridad.md` pasa a «implementado por el backend (spec 009)» con el enlace a `admin.openapi.yaml` y la tabla de códigos real (`BA-SEC-ALREADY-ENROLLED` = 409); `docs/MIGRATION.md` con el estado de la conexión; `bash scripts/sdd/validar-spec.sh specs/002-modulo-seguridad --codigo` sin FAIL (P-V, P-X).
- [X] T044 Prueba contra dev (FR-001, quickstart paso 2): los modales de editar usuario y perfil se abren centrados (`shared/ui/modal/modal.service.ts` centra por defecto; `src/styles/_overlay.scss` con `safe center` y scroll del fondo para modales más altos que la pantalla). `core/state/change-requests.store.ts` y su `.spec.ts`: si `/change-requests` responde algo que no es una lista (la envoltura del backend real, aún sin contrato mapeado en el portal) queda como error de carga en vez de romper la detección de cambios de toda la app. Mapear ese contrato queda para su propia spec.

**Punto de control Fase 7**: `npm run test:ci`, `npm run lint:structure` y `npm run build` en verde; con mocks, quickstart paso 2; contra dev (cuando 001 Fase B esté lista), listar usuarios y perfiles reales.

## Dependencias

- Fase 1 → Fase 2 → historias. **T003 → T004 → T005 → T006 → T007** en orden (mismo modelo); T008 depende de T003; T010 de T008; T011 de T009; T013 de T003; T014 de T009; T015 sin dependencias de seguridad.
- **US1** (Fase 3) depende de la Fase 2. **US2** depende de US1 (misma página y store). **US3** depende de la Fase 2 y usa `UsersStore` de US1 (lista de personas y recarga tras guardar), no de US2.
- Cierre (Fase 6) al final. **Fase 7**: T039, T041 y T042 sin dependencias externas; **T040 depende de T023 de 001** y de T039 (firma de `create`); T043 al final; T044 tras probar contra dev. **T022 de 001** (mensaje sin pre-alta en el login) puede ir en paralelo cuando exista T010.

## Paralelo

- Fase 2: T009, T011, T012, T014 y T015 en paralelo después de T008.
- US1: T017 en paralelo con T016.
- US2: T020 y T021 en paralelo.
- US3: T027, T028 y T029 en paralelo después de T026; luego T030 y T031.

## Estrategia

1. **MVP**: Fases 1–3 (US1): consulta de usuarios con historial y permisos de ver/cambiar ya separados.
2. US2: alta, edición y estado con reglas.
3. US3: perfiles con módulos, roles y personas.
4. Cierre: SC-002…SC-004, accesibilidad, `validar-spec --codigo`.
