# Implementation Plan: Módulo de seguridad — usuarios y perfiles

**Branch**: `feat/001-login-seguridad` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md) | **Depende de**: [001-login](../001-login/spec.md)

## Resumen

Dejar «Usuarios» y «Perfiles» con las decisiones del equipo (perfiles con opciones, acciones y módulos **más** una capa de roles del motor; cambios directos con historial; pre-alta con confirmación por el login
del AD; inactivar aunque ya tenga usuario en el AD) y con cada componente en **cuatro archivos** con sus pruebas. Se hace en tres tiempos: **(A)** estructura y pruebas de lo existente; **(B)** el modelo y el contrato
propuesto (estado `pending`, roles del motor en el perfil, historial); **(C)** las pantallas con esos cambios.

## Contexto técnico

Igual que la 001 (Angular 22, signals, OnPush, Vitest, `.scss`). Los datos vienen de `UsersApi` y `ProfilesApi` (clases abstractas); hoy con `MockUsersApi`/`MockProfilesApi` y, cuando el backend lo defina, con las HTTP.
**Contrato propuesto** (a confirmar con el backend, ver Assumptions de la spec):

| Operación | Ruta propuesta | Notas |
|---|---|---|
| Listar usuarios | `GET /security/users` | estados `PENDING`/`ACTIVE`/`INACTIVE` |
| Buscar en el directorio | `GET /security/directory/{username}` | `404` si no existe en el AD |
| Pre-alta | `POST /security/users` | queda `PENDING` hasta el primer ingreso |
| Cambiar estado / perfil / nombre | `PATCH /security/users/{username}` | directo, registra historial |
| Listar / crear / editar / estado de perfil | `GET/POST/PUT/PATCH /security/profiles` | `options[]`, `actions[]`, `modules[]`, `roles[]` (`request`/`approve`/`audit`) |
| Historial de seguridad | `GET /security/history` | quién, cuándo, antes y después |

Los códigos de error llegan como código y se traducen en el portal; los conflictos de edición, por `rowVersion`.

## Estructura destino

```text
src/app/features/users/
├── users-page.ts / .html / .scss / .spec.ts
├── add-user-dialog.ts / .html / .scss / .spec.ts       # pre-alta con búsqueda en el directorio
├── edit-user-dialog.ts / .html / .scss / .spec.ts      # perfil, nombre y estado (incluye inactivar)
src/app/features/profiles/
├── profiles-page.ts / .html / .scss / .spec.ts
├── profile-form-dialog.ts / .html / .scss / .spec.ts   # pestañas: «Menú y acciones» y «Roles del motor»
├── permission-groups.ts (+ .spec.ts)                   # agrupa opciones, acciones y módulos
src/app/core/state/users.store.ts / profiles.store.ts (+ .spec.ts cada uno)
src/app/core/api/{users,profiles}.api.ts + mock + http (+ .spec.ts)
```

## Decisiones

- **Estado `pending`** en el modelo del portal; el backend hoy solo tiene `ACTIVE`/`INACTIVE`: se registra como requisito para su spec de seguridad (no se cambia el contrato actual).
- **Dos capas en el formulario de perfil**: pestaña 1 opciones de menú, acciones y módulos; pestaña 2 roles del motor. Guardar es una sola operación.
- **Reglas en el portal y en el servicio**: no desactivarse a sí mismo; no inactivar al último administrador activo; no dejar el motor sin un perfil con «aprobar» (el servicio es quien decide; el portal las anticipa).
- **Regla de estructura** (T008 de la 001) aplica a `features/users` y `features/profiles`.
- **Historial**: el portal muestra el resultado del servicio y no aplica cambios locales antes de la respuesta.

## Riesgos

- El servicio de seguridad del backend no existe: todo lo de la Fase C corre con simulador hasta su spec.
- Perfil y rol pueden divergir (un perfil con «aprobar» cuyo rol del motor no existe): el servicio debe validarlo; el portal solo ofrece los roles que `/admin/me` reconoce.

## Constitution Check

Contra `.specify/memory/constitution.md` v1.0.0.

| Principio | Estado | Cómo se cumple |
|---|---|---|
| P-I Spec y trazabilidad | ✅ Cumple | spec, plan y tareas en `specs/002-modulo-seguridad`; `Origen:` y trailers en cada cambio. |
| P-II Cuatro archivos | ✅ Cumple | T001–T003 separan páginas y diálogos; T008 extiende `lint:structure` a `features/users` y `features/profiles`. |
| P-III Capas y alias | ✅ Cumple | `features/users` y `features/profiles`; estado en `core/state`; contratos en `core/api`. |
| P-IV Angular moderno | ✅ Cumple | standalone, OnPush, zoneless, signals; formularios reactivos tipados. |
| P-V Contratos y datos | ✅ Cumple | `UsersApi`/`ProfilesApi` abstractas con simulador; **contrato propuesto** en `contracts/security-api.md`; estados como códigos. |
| P-VI Seguridad | ✅ Cumple | botones de cambio solo con la capacidad del backend; cambios directos con historial; sin datos personales en logs. |
| P-VII Textos y accesibilidad | ✅ Cumple | textos por `i18n`; tablas y diálogos con teclado y etiquetas. |
| P-VIII Pruebas | ✅ Cumple | `.spec.ts` por componente y almacén; cobertura ≥ 80 % (T008, T027). |
| P-IX Idioma y estilo | ✅ Cumple | código en inglés; textos de pantalla y documentación en español; `.scss`. |
| P-X Calidad y entrega | ✅ Cumple | `lint:structure`, `test:ci` y `build` en cada punto de control; MR a `main`. |

**Revisión posterior al diseño**: la Fase C depende de un servicio de backend que aún no existe; se corre con simulador y el contrato propuesto queda registrado (T013).

## Complexity Tracking

Sin incumplimientos que justificar.
