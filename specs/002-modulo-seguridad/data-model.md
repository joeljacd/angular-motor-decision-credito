# Modelo de datos — 002-modulo-seguridad

Modelo del portal (`core/auth/auth.models.ts` y `core/api/*.api.ts`); lo alimentan los simuladores o el adaptador HTTP contra `admin.openapi.yaml` 1.5.0 ([contrato](contracts/security-api.md)). Los estados viajan como **códigos** en mayúsculas en el contrato (`PENDING`, `ACTIVE`, `INACTIVE`); el
adaptador HTTP los pasa al modelo del portal en minúsculas y la pantalla los traduce (FR-002).

## Entidades

| Entidad | Campos | Reglas |
|---|---|---|
| `User` | `id`, `username` (usuario de red, sin dominio), `name`, `email`, `jobTitle`, `profile` (id \| `null`), `status` (`pending` \| `active` \| `inactive`), `lastAccess` (\| `null`), `rowVersion` | `username` único. `name` = `fullName` del backend (el usuario de red mientras sea `null`); el backend manda `profile` como `{id, code, name}`. Un solo perfil o ninguno; sin perfil = sin acceso. Se crea solo por pre-alta con `username` (≤ 128) y `email` (formato válido, ≤ 256) **obligatorios** en el portal (FR-013, FR-014). |
| `Profile` | `id`, `code`, `name`, `description`, `status` (`active` \| `inactive`), `updatedAt`, `options[]` (`OptionKey`), `roles[]` (`EngineRole`), `members[]` (usernames), `rowVersion` | `code` y `name` únicos. `options` ⊆ catálogo. `roles` ⊆ {`request`, `approve`, `audit`}. |
| `PermissionModule` (catálogo local) | `id`, `title`, `options[]` (pantallas), `actions[]` (capacidades de acción) | En sincronía con `nav.config.ts` (prueba). Hoy la única acción es `cap.security.admin` en «Seguridad». |
| `SecurityChange` (historial) | `id`, `at`, `by`, `entity` (`user` \| `profile`), `key` (username o id del perfil), `label` (sujeto), `type` (`action` del backend: `created` \| `status` \| `options` \| `roles` \| `members` \| `data`), `before`, `after` | Solo lectura; lo escribe el servicio. |
| `SecurityHistoryFilter` | `entity`, `key?`, `from?`, `to?` (`yyyy-MM-dd`), `page`, `size` (viaja como `pageSize`) | Paginado por el servicio. |

`OptionKey` = pantallas (`SCREEN_KEYS`) + `cap.security.admin`. `EngineRole` = `request` \| `approve` \| `audit`. `cap.request`/`cap.approve` dejan de ser `OptionKey` (research R-02).

## Estados del usuario

```text
(pre-alta) ──► PENDING ──(primer ingreso con el AD, backend)──► ACTIVE
                  │                                              │
                  └──────────(inactivar)──► INACTIVE ◄──(inactivar)┘
INACTIVE ──(reactivar)──► ACTIVE si lastAccess ≠ null; PENDING si nunca entró
```

## Estados del perfil

`ACTIVE` ⇄ `INACTIVE`. Un perfil inactivo conserva `members`, pero sus personas no reciben `options` ni `roles` en la sesión.

## Derivados de sesión (`MeInfo`, spec 001)

- `opts` = `profile.options` si usuario `active` y perfil `active`; si no, vacío.
- `canRequest`/`canApprove`/`canAudit` = `profile.roles` incluye `request`/`approve`/`audit` (mismas condiciones).
- `canAdminSecurity` = `opts` incluye `cap.security.admin`.

## Reglas (servicio decide; el portal anticipa en `core/state/security-rules.ts`)

| Regla | Dónde aplica | Error |
|---|---|---|
| Nadie se inactiva a sí mismo | Usuarios: estado | `BA-SEC-SELF` |
| Siempre queda ≥ 1 administrador activo (persona `active` con perfil `active` que tiene `cap.security.admin`) | inactivar persona, quitarla del perfil, quitar `cap.security.admin`, desactivar perfil | `BA-SEC-LAST-ADMIN` |
| Siempre queda ≥ 1 perfil `active` con `approve` | quitar `approve`, desactivar perfil | `BA-SEC-LAST-APPROVER` |
| Nadie se quita a sí mismo de su perfil | Perfiles: miembros | `BA-SEC-SELF` |
| `code`/`name` únicos | Perfiles: guardar | `BA-SEC-DUPLICATE` con `details[].field` |
| Pre-alta repetida | Usuarios: crear | `BA-SEC-ALREADY-ENROLLED` (409, sin diálogo global de conflicto) |
| Edición concurrente | cualquier cambio | `409` con datos actuales (`rowVersion`) |
| Ingreso sin pre-alta | login (spec 001) | `BA-SEC-NOT-ENROLLED` (403) |
| Opciones y roles fuera del catálogo | Perfiles: guardar | `BA-SEC-UNKNOWN-OPTION`, `BA-SEC-UNKNOWN-ROLE` (422) |
| Sin llave de firma | cualquier cambio | `BA-CRE-5002` (503): cambios bloqueados |
