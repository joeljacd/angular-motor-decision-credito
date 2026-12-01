# Contrato — Autenticación y capacidades (001-login)

Vigentes (no los cambia esta spec). El portal los **consume**. Verificados contra dev el 2026-11-29 (gateway `http://172.18.14.45:5080`).

## Bases de URL

Todo pasa por el **gateway** del banco; el portal no llama directo a ningún contenedor.

| Servicio | Base | Configuración del portal |
|---|---|---|
| Identidad de la plataforma | `{gateway}/auth` | `authBaseUrl` |
| Administración del motor (spec 010 del backend) | `{gateway}/credits/decision-engine-admin/api/v1/admin` | `adminApiBaseUrl` |

- La administración **solo** se alcanza por `/credits/decision-engine-admin`: por el prefijo del motor (`/credits/decision-engine`) cualquier ruta
  `/api/v1/admin/...` responde `404`. No hay fachada ni redirección.
- El portal no usa el motor (`/credits/decision-engine`: evaluar, grabar, schema); eso es de la originación con su cuenta de aplicación.
- Descubrimiento: `GET {gateway}/auth/.well-known/openid-configuration` (emisor `{gateway}/auth`, `token_endpoint`, `revocation_endpoint`, `jwks_uri`).

## `POST {authBaseUrl}/token` (`application/x-www-form-urlencoded`)

| Caso | Campos |
|---|---|
| Iniciar sesión | `grant_type=password`, `client_id=credits-decision-engine-frontend`, `username`, `password` |
| Renovar | `grant_type=refresh_token`, `client_id=credits-decision-engine-frontend`, `refresh_token` |

Cliente **público** (sin secreto). Respuesta `200`: `access_token` (JWT RS256), `token_type=Bearer`, `expires_in` (900), `refresh_token`,
`refresh_expires_in` (28 800). Claims del token: `sub`, `preferred_username`, `name`, `roles`, `businessUnit`, `branch`.

| Respuesta | Significado | Qué muestra el portal |
|---|---|---|
| `400` `{"error":"invalid_grant"}` en el login | usuario o contraseña incorrectos (o cuenta bloqueada en el AD, que no se distingue) | «usuario o contraseña incorrectos» |
| `400` `{"error":"invalid_grant"}` al renovar | refresh token vencido o revocado | cierra la sesión y vuelve al login |
| `401` `{"error":"invalid_client"}` | el `client_id` no existe: error de configuración del portal | «no se pudo iniciar sesión» (no es culpa del usuario) |
| `5xx`, sin respuesta o error de red | servicio caído | «no se pudo iniciar sesión, intente de nuevo» |

## `POST {authBaseUrl}/revoke` (`application/x-www-form-urlencoded`)

Revocación del refresh token al cerrar sesión (RFC 7009): `token=<refresh_token>`, `token_type_hint=refresh_token`,
`client_id=credits-decision-engine-frontend`. Responde `200` aunque el token ya no sea válido; si falla, el portal igual cierra la sesión local.

## `GET {adminApiBaseUrl}/me` (Bearer)

Contrato: `ba-motor-credito-backend/docs/contratos/admin.openapi.yaml`, operación `adminGetMe` (versión 1.5.0). Respuesta con la envoltura del motor
(`{ success, data, error, meta }`); `data` es `AdminMe`:

| Campo | Tipo | Uso en el portal |
|---|---|---|
| `user` | string | identificador de la persona |
| `displayName` | string | nombre en la barra y el menú de usuario |
| `roles[]` | string | roles del motor del perfil |
| `canRequest`, `canApprove`, `canAudit` | boolean | capacidades (FR-006) |
| `canAdminSecurity` | boolean | administra usuarios y perfiles (spec 002) |
| `profile` | `{code, name}` o `null` | perfil de la persona |
| `options[]` | string | opciones de pantalla del perfil: arman el menú (spec 002) |
| `rolesSealValid`, `rolesSealState` | — | **obsoletos** desde la 1.5.0, siempre `true` / `VALID`: el portal no los usa |

Para llegar a la operación, el token debe traer en `roles` uno de `motor-decision.config.audit`, `motor-decision.config.admin` o
`motor-decision.config.approver`, y ser de una **persona** (un token de cuenta de aplicación responde `403`).

| Respuesta | `error.code` | Qué hace el portal |
|---|---|---|
| `401` | — | token ausente o vencido: renovar una vez; si no, cerrar sesión |
| `403` | `BA-SEC-NOT-ENROLLED` | sin pre-alta: descarta la sesión, login con «comunícate con el administrador» |
| `403` | `BA-SEC-NO-ACCESS` | persona inactiva, sin perfil o con perfil inactivo: descarta la sesión, login con «no tiene acceso al portal» |
| `403` | otro (p. ej. `BA-CRE-2101`) | el token no trae el rol de acceso: igual que `BA-SEC-NO-ACCESS` |
| `404` | — | igual que `BA-SEC-NO-ACCESS` |
| `5xx` o red | — | «no se pudo iniciar sesión, intente de nuevo»; no se abre sesión |

## CORS y desarrollo local

El gateway de dev solo permite el origen `http://172.18.14.45:4200`. El portal corriendo en `http://localhost:4200` **no** puede llamar al
gateway directo (el navegador bloquea por CORS). En desarrollo, `ng serve` usa un **proxy** (`proxy.conf.json`) que reenvía `/auth` y
`/credits` al gateway: el navegador ve el mismo origen y las bases quedan relativas (`/auth`, `/credits/decision-engine-admin/api/v1/admin`).
En los ambientes publicados el portal se sirve detrás del gateway o desde un origen que el gateway tenga permitido.
