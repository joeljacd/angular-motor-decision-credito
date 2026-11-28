# Modelo de datos — 001-login

Estado del portal (no hay base de datos). Tipos en `src/app/core/auth/auth.models.ts`.

| Entidad | Campos | Dónde vive | Notas |
|---|---|---|---|
| `Session` | `accessToken`, `refreshToken`, `expiresAt` (ISO), `userId` (`sub`) | `sessionStorage` (clave `session`) | hoy: `token`, `userId`, `startedAt`; cambia en T013 |
| `MeInfo` (capacidades) | `id`, `name`, `initials`, `roles[]`, `canRequest`, `canApprove`, `canAudit`, `rolesSealValid`, `opts[]` | señal en `AuthService` | `opts` (menú) viene del perfil (spec 002) mientras el backend no lo entregue |
| Destino | `returnUrl` interno o primera pantalla permitida | parámetro de la ruta | solo rutas que empiezan con `/` |

## Transiciones

`sin sesión` → (login correcto + `/admin/me` correcto) → `autenticado` → (401 sin renovación, cierre, `403` en `/admin/me`) → `sin sesión`.
