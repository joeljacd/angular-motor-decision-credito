# Modelo de datos — 001-login

Estado del portal (no hay base de datos). Tipos en `src/app/core/auth/auth.models.ts`.

| Entidad | Campos | Dónde vive | Notas |
|---|---|---|---|
| `Session` | `accessToken`, `refreshToken`, `expiresAt` (ISO), `userId` (`preferred_username` o `sub`), `startedAt` (ISO) | `sessionStorage` (clave `bamz.portal.session`) | una sesión guardada con el formato anterior se descarta al arrancar |
| `MeInfo` (capacidades) | `id` (`user`), `name` (`displayName`), `initials`, `roles[]`, `canRequest`, `canApprove`, `canAudit`, `canAdminSecurity`, `profile` (`{code,name}` o `null`), `opts[]` (`options`) | señal en `AuthService` | todo sale de `/admin/me` (contrato 1.5.0); `rolesSealValid` es obsoleto y se ignora |
| Destino | `returnUrl` interno o primera pantalla permitida | parámetro de la ruta | solo rutas que empiezan con `/` |

## Transiciones

`sin sesión` → (login correcto + `/admin/me` correcto) → `autenticado` → (401 sin renovación, cierre, `403` en `/admin/me`) → `sin sesión`.
