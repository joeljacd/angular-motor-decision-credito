# Implementation Plan: Módulo de seguridad — usuarios y perfiles

**Branch**: `001-login` | **Date**: 2026-11-28 (rehecho tras `/speckit-clarify` del mismo día) | **Spec**: [spec.md](spec.md) | **Depende de**: [001-login](../001-login/spec.md)

## Resumen

«Usuarios» queda para **crear (pre-alta) y editar personas con su estado** (`pendiente`, `activo`, `inactivo`). «Perfiles» concentra el acceso: al crear o editar un perfil se ven **todos los módulos con sus opciones y
acciones**, la capa de **roles del motor** (solicitar, aprobar, auditar) y la **lista de usuarios con una casilla** para asignarlos (un solo perfil por persona). Ambas pantallas tienen una pestaña **«Historial»**. Ver
depende de la opción de pantalla; cambiar, de la nueva capacidad `cap.security.admin`. Todo con el contrato propuesto y simuladores, y cada componente en cuatro archivos con sus pruebas.

Se hace en tres tiempos: **(A)** modelo, contrato propuesto, simuladores, stores y reglas; **(B)** Usuarios; **(C)** Perfiles; e **(D)** historial y cierre (regla de estructura, cobertura, efecto en 001).

## Contexto técnico

| Tema | Valor |
|---|---|
| Lenguaje y marco | TypeScript, Angular 22 standalone, zoneless, signals, OnPush, formularios reactivos tipados |
| Estado | `core/state`: `UsersStore`, `ProfilesStore`, nuevo `SecurityHistoryStore`; reglas puras en `core/state/security-rules.ts` |
| Contratos | `core/api/users.api.ts`, `profiles.api.ts`, nuevo `security-history.api.ts` (abstractas) con `mock/` y `http/`; `provideApis()` elige por `environment.useMocks` |
| Contrato del backend | **Propuesto**: [contracts/security-api.md](contracts/security-api.md) (no existe aún; research R-01) |
| Pruebas | Vitest + jsdom; `.spec.ts` por componente, store, API mock y reglas; cobertura de líneas ≥ 80 % |
| Escala | Hasta 500 usuarios filtrados en cliente (SC-003); historial paginado por el servicio |
| Dependencias nuevas | Ninguna |

## Decisiones (detalle en [research.md](research.md))

- **Dos capas en el perfil** (R-02): `options` (pantallas y acciones del portal) y `roles` (motor). `cap.request`/`cap.approve` salen de `options`; `MeInfo.canRequest/canApprove/canAudit` se calculan desde `roles`.
- **Permisos** (R-03): ver = opción `users`/`profiles`; cambiar = `cap.security.admin` (`MeInfo.canAdminSecurity`); administrador = persona activa con perfil activo que la tiene.
- **Catálogo de módulos** (R-04): `PERMISSION_GROUPS` se mueve a `core/auth/permission-catalog.ts` como módulos con `options` y `actions`.
- **Pre-alta sin perfil** (R-05): crea `PENDING` y sin perfil; reactivar vuelve a `ACTIVE` o `PENDING` según haya entrado o no.
- **Ingreso sin pre-alta** (R-06): `403 BA-SEC-NOT-ENROLLED`; el texto vive en i18n y la rama de error en el login de 001.
- **Guardar perfil = una operación** (R-07) con `members`; resumen previo de agregados, quitados y movidos; luego se recarga `UsersStore`.
- **Reglas anticipadas** (R-08) en funciones puras; el error del servicio manda.
- **Historial** (R-09): `SecurityHistoryStore` + componente de kit `ui-change-log` en `shared/ui/data/change-log/`.
- **Perfil inactivo** (R-10): conserva miembros, no da acceso; se bloquea si deja sin administrador o sin aprobador.

## Estructura destino

```text
src/app/core/auth/
├── auth.models.ts                 # User.profile nullable, UserStatus con 'pending', Profile.options/roles/members, EngineRole
├── permissions.ts                 # CAPABILITY_KEYS = ['cap.security.admin']
├── permission-catalog.ts (+ .spec.ts)   # módulos con options y actions (antes features/profiles/permission-groups.ts)
└── me.ts (+ .spec.ts)             # roles desde Profile.roles; canAdminSecurity
src/app/core/api/
├── users.api.ts · profiles.api.ts · security-history.api.ts
├── mock/mock-security.ts (+ .spec.ts)   # reglas del servicio simuladas, rowVersion, historial
└── http/http-audit-security.ts          # (existente) HttpUsersApi/HttpProfilesApi + HttpSecurityHistoryApi; mapea PENDING/ACTIVE/INACTIVE ↔ pending/active/inactive
src/app/core/state/
├── users.store.ts · profiles.store.ts · security-history.store.ts (+ .spec.ts cada uno)
└── security-rules.ts (+ .spec.ts)
src/app/shared/ui/data/change-log/
└── change-log.ts / .html / .scss / .spec.ts       # tabla genérica de cambios con filtro de fechas y paginación
src/app/features/users/
├── users-page.ts / .html / .scss / .spec.ts       # pestañas «Usuarios» e «Historial»
├── users-table.ts / .html / .scss / .spec.ts      # filas, estado (tag) y acción inactivar/reactivar
├── add-user-dialog.ts / .html / .scss / .spec.ts  # pre-alta: usuario de red y correo obligatorios
└── edit-user-dialog.ts / .html / .scss / .spec.ts # datos editables y estado; perfil solo lectura
src/app/features/profiles/
├── profiles-page.ts / .html / .scss / .spec.ts            # pestañas «Perfiles» e «Historial»
├── profile-form-dialog.ts / .html / .scss / .spec.ts      # datos, módulos, roles, usuarios y resumen al guardar
├── profile-modules-picker.ts / .html / .scss / .spec.ts   # todos los módulos con opciones y acciones (casillas)
├── profile-roles-picker.ts / .html / .scss / .spec.ts     # solicitar, aprobar, auditar
└── profile-members-picker.ts / .html / .scss / .spec.ts   # usuarios con casilla, búsqueda y aviso de perfil que pierde
```

Se eliminan `features/users/user-dialogs.ts` y `features/profiles/profile-dialogs.ts` (varios componentes con plantilla en línea).

## Fases

| Fase | Qué | Punto de control |
|---|---|---|
| A · Base | Modelo y catálogo; `cap.security.admin`; `me.ts` con roles; contrato propuesto en las APIs; simulador con reglas, `rowVersion` e historial; stores y `security-rules` con pruebas | Pruebas de `core/` y de guards de 001 en verde |
| B · Usuarios | Página con filtros y estados; tabla; pre-alta; edición y estado; botones según `canAdminSecurity` | `lint:structure` con `features/users` |
| C · Perfiles | Formulario con módulos, roles y miembros; resumen; desactivar con aviso y reglas | `lint:structure` con `features/profiles` |
| D · Historial y cierre | `ui-change-log`, pestañas de historial; texto de `BA-SEC-NOT-ENROLLED` y rama del login (001); cobertura | `test:ci` y `build`; `validar-spec` sin FAIL |

## Riesgos

- La rama `001-login` es compartida por 001 y 002 (AGENTS.md); el aviso G1 del validador es esperado.
- El servicio de seguridad del backend no existe: todo corre con simulador; el contrato puede cambiar cuando el backend lo defina (las APIs abstractas aíslan el cambio).
- Mover `cap.request`/`cap.approve` a `roles` toca `me.ts` y `permissions.ts`, compartidos con 001: se cubre con las pruebas de guards y de `me.ts` existentes.
- Guardar un perfil con muchos miembros mueve personas de otros perfiles: el resumen previo y la confirmación evitan cambios no intencionales.
- El rechazo del ingreso sin pre-alta depende del backend; mientras tanto el simulador lo reproduce.

## Constitution Check

Contra `.specify/memory/constitution.md` v1.0.0 (antes y después del diseño).

| Principio | Estado | Cómo se cumple |
|---|---|---|
| P-I Spec y trazabilidad | ✅ Cumple | Spec aclarada, plan y tareas en `specs/002-modulo-seguridad`; `// Origen:` en cada `.ts` tocado (incluidos `me.ts` y `permissions.ts`, que suman la línea de 002 sin borrar la de 001) y trailers `Spec`/`Task`. |
| P-II Cuatro archivos | ✅ Cumple | Cada página, tabla, diálogo, selector y `ui-change-log` en `.ts/.html/.scss/.spec.ts`; se eliminan los archivos con plantillas en línea; `STRUCTURE_DIRS` suma `features/users`, `features/profiles` y `shared/ui/data/change-log`. |
| P-III Capas y alias | ✅ Cumple | El catálogo sube de `features/profiles` a `core/auth`; el historial compartido va a `shared/ui` (genérico) y `core/state`; Usuarios y Perfiles no se importan entre sí; `nav.config.ts` ↔ `app.routes.ts` sin cambios de rutas. |
| P-IV Angular moderno | ✅ Cumple | Standalone, OnPush, zoneless, signals, `input()`/`output()`, `@if/@for` con `track`, formularios reactivos tipados; sin `any`. |
| P-V Contratos y datos | ✅ Cumple | Componentes → stores → APIs abstractas con `mock/` y `http/`; contrato **propuesto** en `contracts/security-api.md`; estados y errores como códigos traducidos. |
| P-VI Seguridad | ✅ Cumple | Botones según `canAdminSecurity` que entrega `/admin/me`; el servicio decide las reglas y el portal las anticipa; mensaje de «sin pre-alta» sin datos personales; sin mocks en producción. |
| P-VII Textos y accesibilidad | ✅ Cumple | Textos y motivos de reglas por `core/i18n`; casillas con etiqueta, pestañas y tablas navegables por teclado, `aria-live` para avisos y carga. |
| P-VIII Pruebas | ✅ Cumple | `.spec.ts` por componente, store, reglas, catálogo y simulador: carga, vacío, error, éxito, cada interacción y cada regla; cobertura ≥ 80 %. |
| P-IX Idioma y estilo | ✅ Cumple | Código en inglés; textos, comentarios y documentación en español; `.scss` con tokens; sin dependencias nuevas. |
| P-X Calidad y entrega | ✅ Cumple | `lint:structure`, `test:ci` y `build` en cada punto de control; `validar-spec --codigo` antes del MR a `main`. |

**Revisión posterior al diseño**: sin incumplimientos. Dos puntos para el arquitecto: el cambio en `me.ts`/`permissions.ts` afecta a 001 (R-02) y la rama de login de `BA-SEC-NOT-ENROLLED` es de 001 (R-06).

## Complexity Tracking

Sin incumplimientos que justificar.
