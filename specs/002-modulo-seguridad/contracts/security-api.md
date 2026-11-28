# Contrato **propuesto** — Seguridad (002-modulo-seguridad)

No existe en el backend (ver `research.md` R-01). Es la propuesta que el portal consume con simuladores y que la spec de seguridad del backend deberá confirmar o ajustar. Base: `{base}/credits/decision-engine/api/v1`.
Todas las respuestas usan la envoltura del motor; los errores llegan como código (`BA-…`); los cambios son directos y generan historial.

| Operación | Método y ruta | Cuerpo / respuesta |
|---|---|---|
| Listar usuarios | `GET /security/users` | `[{username, name, email, jobTitle, profile, status: PENDING\|ACTIVE\|INACTIVE, lastAccess, rowVersion}]` |
| Buscar en el directorio | `GET /security/directory/{username}` | `{username, name, email, area}`; `404` si no existe |
| Pre-alta | `POST /security/users` | `{username, profile}` → usuario `PENDING` |
| Cambiar usuario | `PATCH /security/users/{username}` | `{profile?, status?, rowVersion}` → usuario; `409` si cambió |
| Listar perfiles | `GET /security/profiles` | `[{id, code, name, description, status, options[], actions[], modules[], roles[], rowVersion}]` |
| Crear / editar perfil | `POST` / `PUT /security/profiles[/{id}]` | cuerpo del perfil; `422` con `details[].field` si código o nombre repetido |
| Estado del perfil | `PATCH /security/profiles/{id}` | `{status, rowVersion}` |
| Historial | `GET /security/history` | `[{at, by, entity, key, before, after}]` |

Reglas del servicio: no inactivar al propio usuario ni al último administrador activo; el motor no queda sin un perfil activo con rol `approve`. Requisito para `app_user` del backend: estado `PENDING` además de `ACTIVE`/`INACTIVE`.
