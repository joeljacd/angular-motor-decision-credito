# Contrato — Seguridad (002-modulo-seguridad)

**Vigente**: lo implementa el backend en su spec 009, contrato `ba-motor-credito-backend/docs/contratos/admin.openapi.yaml` 1.5.0 (operaciones `adminSec*`).
Las diferencias con la propuesta original del portal están en `ba-motor-credito-backend/specs/009-seguridad-usuarios-perfiles/contracts/diferencias-frontend.md`.
Si este archivo y el OpenAPI no coinciden, manda el OpenAPI.

**Base**: `{adminApiBaseUrl}/security` = `{gateway}/credits/decision-engine-admin/api/v1/admin/security` (`adminApiBaseUrl` lo define la spec 001, T023).
Por `/credits/decision-engine` responde `404`.

- Todas las respuestas usan la envoltura del motor `{ success, data, error, meta }`: el adaptador HTTP devuelve `data` y, en un error, lee `error.code` y `error.details`.
- Los cambios son directos, quedan en un historial firmado y exigen `cap.security.admin`. Las consultas exigen la opción de pantalla (`users` o `profiles`).
- Los estados viajan en mayúsculas (`PENDING`, `ACTIVE`, `INACTIVE`) y el portal los convierte a minúsculas en su modelo.

## Usuarios (`UsersApi`)

| Operación | Método y ruta | Cuerpo / respuesta (`data`) |
|---|---|---|
| Listar | `GET /security/users` | `[{username, fullName\|null, email\|null, jobTitle\|null, profile: {id, code, name}\|null, status, lastAccess\|null, rowVersion}]` |
| Pre-alta | `POST /security/users` | `{username, email}` → `201` usuario `PENDING`, `profile: null`, `fullName: null`. El backend acepta `email` opcional, pero el **portal lo exige** (FR-013). `409` `BA-SEC-ALREADY-ENROLLED` si ya tiene alta. |
| Editar (estado y cargo) | `PATCH /security/users/{username}` | `{status?: ACTIVE\|INACTIVE, jobTitle?, rowVersion}` → usuario. Al reactivar, el backend devuelve `ACTIVE` o `PENDING` según si la persona ya entró. `409` si cambió la versión; `422` `BA-SEC-SELF` / `BA-SEC-LAST-ADMIN` / `BA-SEC-LAST-APPROVER`. |

**No existe la búsqueda en el directorio** (`/security/directory/{username}`): el backend no consulta el AD.
`fullName` llega con el primer ingreso; mientras sea `null`, el portal muestra el usuario de red. El perfil **no** se cambia aquí: se asigna desde Perfiles.

Mapeo en el portal:

| Backend | Portal (`User`) |
|---|---|
| `fullName` | `name`, o el usuario de red si es `null` |
| `profile.id` | `profile`, o `null` |
| `status` en mayúsculas | `status` en minúsculas |

## Perfiles (`ProfilesApi`)

| Operación | Método y ruta | Cuerpo / respuesta (`data`) |
|---|---|---|
| Listar | `GET /security/profiles` | `[{id, code, name, description, status, options[], roles[], members[], updatedAt, rowVersion}]` |
| Crear | `POST /security/profiles` | `{code (≤30), name (≤100), description, options[], roles[], members[]}` → `{profile, moved, removed}` |
| Editar (una sola operación) | `PUT /security/profiles/{id}` | `{code, name, description, options[], roles[], members[], rowVersion}` → `{profile, moved: [{userName, fromProfile: {id, code}\|null}], removed}` |
| Estado | `PATCH /security/profiles/{id}` | `{status: ACTIVE\|INACTIVE, rowVersion}` → perfil |

**Errores al guardar** (`422`):
- `BA-SEC-DUPLICATE`, con `details[].field` = `code` o `name`.
- `BA-SEC-UNKNOWN-OPTION` y `BA-SEC-UNKNOWN-ROLE`.
- `BA-SEC-LAST-ADMIN`, `BA-SEC-LAST-APPROVER` y `BA-SEC-SELF`.

**Otros errores:** `409` por `rowVersion` (`BA-CRE-3511`) y `503` `BA-CRE-5002` cuando no hay llave de firma.

**Reglas de los campos:**
- `members` asigna: quien estaba en otro perfil pasa a este, y quien se quita queda sin perfil.
- `roles` ⊆ {`request`, `approve`, `audit`}.
- `options` son claves del catálogo del backend (12 claves). **`m-roles` ya no existe.**

## Historial (`SecurityHistoryApi`)

| Operación | Método y ruta | Cuerpo / respuesta (`data`) |
|---|---|---|
| Consultar | `GET /security/history?entity=user\|profile&key=&from=&to=&page=&pageSize=` | `{items: [{id, at, by, entity, key, label, action, before, after}], total}` |

El parámetro es `pageSize`, no `size`. El portal mapea `action` a su `type` y usa `label` como el sujeto del cambio.

## Errores que el portal traduce

| Código | HTTP | Dónde se muestra |
|---|---|---|
| `BA-SEC-ALREADY-ENROLLED` | 409 | Campo «usuario» del alta. **No** abre el diálogo global de conflicto. |
| `BA-SEC-DUPLICATE` | 422 | Campo `code` o `name` del perfil |
| `BA-SEC-SELF`, `BA-SEC-LAST-ADMIN`, `BA-SEC-LAST-APPROVER` | 422 | Aviso del diálogo o de la fila |
| `BA-SEC-UNKNOWN-OPTION`, `BA-SEC-UNKNOWN-ROLE` | 422 | Aviso del diálogo de perfil |
| `BA-CRE-1201` | 422 | En el campo, según `details[].field` |
| `409` de versión (`BA-CRE-3511`) | 409 | Diálogo global de conflicto y recarga |
| `BA-CRE-5002` | 503 | Llave de firma no disponible: cambios bloqueados |

## Login (afecta a 001)

El ingreso de quien no tiene pre-alta responde `403 BA-SEC-NOT-ENROLLED`. La persona inactiva, sin perfil o con perfil inactivo recibe `403 BA-SEC-NO-ACCESS`.

## Sin uso en esta spec

`GET /security/catalog` (el catálogo sigue siendo local en `core/auth/permission-catalog.ts`, alineado con las 12 claves) y `GET /security/integrity`.
