# Modelo de datos — 002-modulo-seguridad

Modelo del portal (`core/auth/auth.models.ts`); hoy lo alimentan los simuladores. Los códigos de estado viajan como texto en inglés y se traducen en pantalla.

| Entidad | Campos | Reglas |
|---|---|---|
| `User` | `id`, `username` (usuario de red, sin dominio), `name`, `email`, `jobTitle`, `profile` (id), `status` (`pending` \| `active` \| `inactive`), `lastAccess` | `username` único; `pending` → `active` en el primer ingreso con el AD; no se puede inactivar a sí mismo ni al último administrador activo |
| `DirectoryUser` | `username`, `name`, `email`, `area` | solo lectura; `404` si no existe en el AD |
| `Profile` | `id`, `code`, `name`, `description`, `status` (`active` \| `inactive`), `updatedAt`, `options[]`, `actions[]`, `modules[]`, `roles[]` | `code` y `name` únicos; `roles` ⊆ {`request`, `approve`, `audit`}; al menos un perfil activo con `approve` |
| `SecurityChange` (historial) | `at`, `by`, `entity` (`user` \| `profile`), `key`, `before`, `after` | solo lectura; lo escribe el servicio |

## Relaciones

`User.profile` → `Profile.id`. Un perfil inactivo deja sin opciones a sus personas (se avisa a cuántas afecta). Las capacidades de la sesión (spec 001) salen de `/admin/me`; los perfiles definen el menú.
