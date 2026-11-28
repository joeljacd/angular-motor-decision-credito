# Contrato — Autenticación y capacidades (001-login)

Vigentes (no los cambia esta spec). El portal los **consume**.

## `POST {base}/auth/token` (`application/x-www-form-urlencoded`)

| Caso | Campos |
|---|---|
| Iniciar sesión | `grant_type=password`, `client_id=credits-decision-engine-frontend`, `username`, `password` |
| Renovar | `grant_type=refresh_token`, `client_id=credits-decision-engine-frontend`, `refresh_token` |

Respuesta `200`: `access_token`, `token_type=Bearer`, `expires_in` (900), `refresh_token`, `refresh_expires_in` (28 800). Errores: `400`/`401` credenciales o token inválido; `5xx` servicio.
**Revocación del refresh token**: ruta por confirmar con el equipo de Auth (T012).

## `GET {base}/credits/decision-engine/api/v1/admin/me` (Bearer)

Respuesta `200` (`AdminMe`): `user`, `displayName`, `roles[]`, `canRequest`, `canApprove`, `canAudit`, `rolesSealValid`. Roles de acceso en el token: `motor-decision.config.admin`, `…approver`, `…audit`.
`401` sin token o vencido; `403` sin rol de administración; `404` según el contrato. Fuente: `ba-motor-credito-backend/docs/contratos/openapi.yaml` (operación `adminGetMe`).
