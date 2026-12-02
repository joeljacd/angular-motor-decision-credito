# Contrato: canales, productos y solicitudes de cambio

**Spec**: [../spec.md](../spec.md) · **Fuente (manda sobre este documento)**: `ba-motor-credito-backend/docs/contratos/admin.openapi.yaml` 1.5.0,
operaciones `adminListChannels`, `adminListProducts`, `adminListChannelProducts`, `adminCreateChangeRequest` y `adminListChangeRequests`.

Base: `{adminApiBaseUrl}` = `/credits/decision-engine-admin/api/v1/admin`. Todas las respuestas vienen en la envoltura del motor
`{ success, data, error, meta }`. El `Bearer` lo agrega el interceptor (spec 001). Los errores se traducen por `error.code` (`BA-…`).

## Interfaces del portal (`core/api`)

```ts
abstract class ChannelsProductsApi {
  channels(): Observable<MasterCode[]>;          // GET /channels   (todas las páginas)
  products(): Observable<MasterCode[]>;          // GET /products
  channelProducts(): Observable<ChannelProduct[]>; // GET /channel-products
}
// ChangeRequestsApi (existente): list() y create() se conectan al servicio; cancel/approve/reject quedan sin mapear (FR-015).
```

## Lecturas

| Método | Ruta | Parámetros | `data` |
|---|---|---|---|
| `GET` | `/channels` | `page`, `pageSize` (máx. 200); sin `sort`: el adaptador ordena el código como número | `{ items: [{ code, name, active, rowVersion, … }], page, pageSize, total }` |
| `GET` | `/products` | igual | igual |
| `GET` | `/channel-products` | igual | `{ items: [{ channelCode, productCode, active, rowVersion, … }], … }` |
| `GET` | `/change-requests` | `page`, `pageSize`, `status=PENDING` (opcional en `list(filter?)`), `sort=-requestedAt` | `{ items: [ChangeRequest], page, pageSize, total }` |

El adaptador repite la petición con `page = 2, 3…` hasta reunir `total` elementos. **Verificado contra dev el 2026-12-01**: canal y producto llegan como
`{ code, name, active, rowVersion, updatedBy, updatedAt, createdBy, createdAt }`, la combinación como `{ channelCode, productCode, active, rowVersion, …
}` y todas con fechas ISO con zona; `data` trae `{ items, page, pageSize, total }` (`pageSize` por defecto 50).

`ChangeRequest` (servicio): `id` (entero), `entityType`, `entityKey`, `operation`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`,
`EXPIRED`), `currentValue`, `proposedValue`, `requestedBy`, `requestedAt`, `decidedBy`, `decidedAt`, `decisionComment`, `expiresAt`, `rowVersion`. Una solicitud real de dev: `{ id: 5, entityType: "SEAL_VERSION", entityKey: "1-1-2", operation: "SEAL", status: "APPROVED", currentValue: {…}, proposedValue: null, requestedBy, requestedAt, decidedBy, decidedAt, decisionComment: null, expiresAt, rowVersion: 2 }` (sin `highlight` cuando no aplica).

## Versiones de flujo (columna «Versiones»)

`GET /flows/{channel}/{product}` → `data: { channel, product, versions: [{ version, status, sealed, … }] }`. El portal cuenta `versions.length` por cada combinación y suma por canal y por producto
(research R-13). Errores (`403`, `404`, `500`) dejan el conteo en «—».

## Escritura: crear la solicitud

`POST /change-requests`, cuerpo `{ entityType, entityKey, operation, proposedValue }` → `201` con la solicitud creada. **Hoy no hay campo de comentario**: la spec `012-comentario-solicitud-cambio` del backend lo agrega como `comment` (opcional, hasta 500 caracteres; el servicio lo devolverá como `requestComment`). El portal lo envía solo con `features.requestComment` activo.
Valores en [research.md R-3](../research.md). Una sola solicitud pendiente por `(entityType, entityKey)`.

## Errores que la pantalla traduce

| Código | HTTP | Cuándo | Qué ve la persona |
|---|---|---|---|
| `BA-CRE-1201` | 400 | Validación; `details[].field` (`entityKey`, `name`, `channel`, `product`, `operation`) | Error junto al campo, o «Revisa los datos» |
| `BA-CRE-3512` | 409 | Ya hay una solicitud pendiente sobre el elemento | Aviso propio «ya hay una solicitud pendiente sobre este elemento» en el lugar del cambio (formulario o aviso de error); **sin** diálogo global; la pantalla se recarga |
| `BA-CRE-3511` | 409 | El elemento cambió desde que se leyó | Diálogo global de conflicto con «recargar»; la pantalla se recarga |
| `BA-CRE-4302` | 422 | Baja de un elemento en uso (no se pide desde el portal) | Mensaje genérico |
| `BA-CRE-2101` | 403 | Sin la capacidad en `admin_role` | Aviso de permisos (interceptor) |
| `BA-CRE-5002` | 503 | Llave de firma no disponible | Aviso de llave; acciones deshabilitadas |
| `401` | 401 | Token vencido | Renovación automática (spec 001) |

## Lo que el portal no usa

`PUT`/`DELETE` sobre canales y productos (no existen), `GET /change-requests/{id}`, `…/approval`, `…/rejection`, `…/cancellation` (spec de
«Solicitudes de cambio»), `GET /history` y `GET /lookups`.
