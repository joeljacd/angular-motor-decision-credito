# Contrato de seguridad (usuarios, perfiles e historial)

**Estado**: **implementado por el backend** en su spec 009 (`ba-motor-credito-backend/specs/009-seguridad-usuarios-perfiles`), contrato
`ba-motor-credito-backend/docs/contratos/admin.openapi.yaml` 1.5.0 (operaciones `adminSec*`). El portal lo consume desde la spec 002 (Fase 7).
Este archivo era la propuesta del portal; las diferencias que decidió el backend están en
`ba-motor-credito-backend/specs/009-seguridad-usuarios-perfiles/contracts/diferencias-frontend.md`.

**Detalle de rutas, cuerpos y mapeo en el portal**: [specs/002-modulo-seguridad/contracts/security-api.md](../../specs/002-modulo-seguridad/contracts/security-api.md).
Reglas y códigos: [data-model.md](../../specs/002-modulo-seguridad/data-model.md).

## Lo que quedó en el backend

| Tema | Backend (spec 009) |
|---|---|
| Base | `{gateway}/credits/decision-engine-admin/api/v1/admin/security/*` (en el portal: `{adminApiBaseUrl}/security/*`) |
| Respuestas | Envoltura del motor `{ success, data, error, meta }`; fechas ISO; estados `PENDING`, `ACTIVE`, `INACTIVE` |
| Estado del usuario | `PENDING` (pre-alta sin primer ingreso) → `ACTIVE` en el primer ingreso con el AD |
| Pre-alta | `POST /security/users` `{username, email}`, **sin directorio**: el portal exige el correo; `fullName` llega con el primer ingreso |
| Ingreso sin pre-alta | `403` `BA-SEC-NOT-ENROLLED` desde `/admin/me` (spec 001) |
| Perfiles | `options[]` del catálogo (12 claves; `m-roles` retirada), `roles[]` (`request`, `approve`, `audit`) y `members[]`; guardar es una sola operación con `{profile, moved, removed}`; sin descripción |
| Historial | `GET /security/history?entity&key&from&to&page&pageSize` con `label` y `action` |
| Concurrencia | `rowVersion` en usuarios y perfiles; `409` si cambió |
| Extras no usados por el portal | `GET /security/catalog`, `GET /security/integrity` |

## Códigos de error

| Código | HTTP | Cuándo |
|---|---|---|
| `BA-SEC-SELF` | 422 | Inactivarse o quitarse del perfil a uno mismo. |
| `BA-SEC-LAST-ADMIN` | 422 | El cambio deja al portal sin administrador activo. |
| `BA-SEC-LAST-APPROVER` | 422 | El cambio deja al motor sin perfil activo con rol `approve`. |
| `BA-SEC-DUPLICATE` | 422 | Código o nombre de perfil repetido; `details[].field` = `code` \| `name`. |
| `BA-SEC-UNKNOWN-OPTION` / `BA-SEC-UNKNOWN-ROLE` | 422 | Opción o rol fuera del catálogo. |
| `BA-SEC-ALREADY-ENROLLED` | **409** | La persona ya tiene pre-alta. El portal lo muestra en el alta y **no** abre el diálogo global de conflicto. |
| `BA-SEC-NOT-ENROLLED` | 403 | Ingreso con usuario del AD sin pre-alta. |
| `BA-SEC-NO-ACCESS` | 403 | Persona inactiva, sin perfil o con perfil inactivo. |
| `BA-CRE-1201` | 422 | Validación de campos (`details[].field`). |
| `BA-CRE-3511` | 409 | `rowVersion` desactualizado. |
| `BA-CRE-5002` | 503 | El servicio no puede firmar el cambio (llave no disponible). |
