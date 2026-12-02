# Contrato: Acciones (OpenAPI 1.7.0)

Base: `{adminApiBaseUrl}` = `/credits/decision-engine-admin/api/v1/admin`. Sobre `{ success, data, error, meta }`. Autenticación: la sesión del portal (spec 001).

## `GET /actions`

Paginado (`page`, `pageSize` ≤ 200, `sort`). Cada elemento de `data.items`:

```json
{ "code": "C", "name": "Continúa", "severity": 10, "color": "VERDE", "stopsEvaluation": false, "active": true,
  "rowVersion": 1, "updatedBy": "dba", "updatedAt": "2026-12-01T…", "createdBy": "dba", "createdAt": "2026-12-01T…" }
```

El portal pide todas las páginas y ordena por `severity`.

## `GET /actions/{code}/usage`

Desde 1.7.0 (spec 014 del backend). Paginado (`page`, `pageSize`). `404` si el código no existe; una acción desactivada se consulta igual.

```json
{ "items": [ { "policyCode": "PA-001A", "result": "PASS", "channelCode": "1", "productCode": "1", "flowVersion": 3, "flowStatus": "PUBLISHED" } ],
  "page": 1, "pageSize": 200, "total": 1 }
```

Orden: canal, producto, versión descendente, política y resultado. Lista vacía = sin uso. Solo versiones en borrador o publicadas.

## `POST /change-requests`

```json
{ "entityType": "ACTION", "entityKey": "D", "operation": "CREATE",
  "proposedValue": { "name": "Revisión", "severity": 45, "color": "AMARILLO", "stopsEvaluation": false, "active": true },
  "comment": "Motivo del cambio" }
```

- `operation`: `CREATE`, `UPDATE`, `DISABLE` (sin `proposedValue`). `comment` es opcional, hasta 500 caracteres.
- `201` con la solicitud (`id`, `status: PENDING`, `requestComment`…).
- Errores: `400` `BA-CRE-1201` (formato), `BA-CRE-1220` (severidad repetida, `details[].field = severity`), `BA-CRE-1211` (código repetido, `entityKey`);
  `422` `BA-CRE-4302` (en uso, `details[]` con `field = policies` y `code` = políticas separadas por coma); `409` `BA-CRE-3512` (ya hay una pendiente) o `3511` (cambió).

## Lectura de las pendientes

`GET /change-requests?status=PENDING` (ya resuelto en la 003); la marca de la fila sale de `pendingOf('ACTION', code)`.
