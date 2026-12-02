# Modelo de datos: Maestros — Canales y productos

**Spec**: [spec.md](spec.md) · **Contrato**: [contracts/channels-products-api.md](contracts/channels-products-api.md)

Tipos del portal (en inglés, P-IX). Los estados y operaciones viajan como **códigos** y el portal los traduce (P-V).

## MasterCode (canal o producto, misma forma)

| Campo | Tipo | Regla |
|---|---|---|
| `code` | `string` | 1 a 4 dígitos (`^[0-9]{1,4}$`); identificador; único dentro de su tabla; **no se edita** después del alta |
| `name` | `string` | obligatorio, hasta 100 caracteres, sin espacios al inicio ni al final |
| `enabled` | `boolean` | llega como `active` del servicio |
| `rowVersion` | `number` | versión de fila del servicio (para el conflicto `BA-CRE-3511`) |
| `updatedBy`, `updatedAt` | `string`, `string` | auditoría; solo lectura (la fecha llega ISO y se muestra en el formato del portal) |

Las **versiones** no vienen en el listado: se calculan aparte (`VersionCounts`).

## ChannelProduct (combinación)

| Campo | Tipo | Regla |
|---|---|---|
| `channel` | `string` | código de un canal existente (`channelCode` del servicio) |
| `product` | `string` | código de un producto existente (`productCode` del servicio) |
| `enabled` | `boolean` | llega como `active` |
| `rowVersion` | `number` | |

Clave lógica: `canal/producto` (por ejemplo `1/2`). Si la combinación no está en el listado, **no existe** (distinta de «existe deshabilitada»).

### Estado de una celda de la matriz (derivado)

| Estado | Condición | Interruptor | Operación al pedir el cambio |
|---|---|---|---|
| `none` | la combinación no está en el listado | apagado | `CREATE` |
| `off` | existe con `enabled = false` | apagado | `ENABLE` |
| `on` | existe con `enabled = true` | encendido | `DISABLE` |
| bloqueada | canal o producto deshabilitado, o hay solicitud pendiente, o falta la capacidad *Solicitar* | deshabilitado, con el motivo | — |

## ChangeRequest (se amplía el modelo de la spec 001)

Se agregan campos **opcionales** al modelo existente (las otras pantallas de Maestros siguen con el simulador):

| Campo nuevo | Tipo | Origen |
|---|---|---|
| `entityType` | `'CHANNEL' \| 'PRODUCT' \| 'CHANNEL_PRODUCT' \| …` | `entityType` del servicio |
| `entityKey` | `string` | `entityKey` (`1`, `1/2`) |
| `operation` | `'CREATE' \| 'UPDATE' \| 'ENABLE' \| 'DISABLE' \| …` | `operation` |

`ChangeRequestsApi.list(filter?: { status?: RequestStatus })`: con `status` pide `?status=PENDING`; el almacén de solicitudes pide solo las pendientes mientras
«Solicitudes de cambio» no tenga su spec (research R-5).

Mapeo de la respuesta del servicio al modelo existente: `id` numérico → `string`; `status` en mayúsculas (`PENDING`…) → minúsculas (`pending`…);
`requestedBy` → `requester`; `requestedAt` y `expiresAt` ISO → `dd/MM/yyyy`; `currentValue` y `proposedValue` (objetos) → `Record<string, string>` por
aplanado; `decisionComment` → `comment`; `decidedBy` → `approver`.

### NewChangeRequest (entrada)

Se agrega `entity?: { type, key, operation, value? }`. Con `entity`, el adaptador HTTP arma `{ entityType, entityKey, operation, proposedValue }`
(research R-3) y envía el comentario **solo si** `features.requestComment` está activo (y tiene texto); no envía los campos de texto del prototipo (`type`, `element`, `action`, `current`, `proposed`), que siguen usándose
solo con el simulador y las otras pantallas.

## Validaciones del formulario (antes de enviar)

| Campo | Regla | Mensaje |
|---|---|---|
| `code` (solo alta) | 1 a 4 dígitos | «Código de 1 a 4 dígitos» |
| `code` (solo alta) | no repetido en su tabla (comparación con la lista vigente **y** con las solicitudes de alta pendientes) | «Ese código ya existe» |
| `name` | no vacío tras recortar espacios | «Obligatorio» |
| `name` | hasta 100 caracteres | «Máximo 100 caracteres» |

El servicio valida otra vez; un `400` con `details[].field` se muestra junto al campo.

## Estados de la pantalla

| Estado | Cuándo | Se muestra |
|---|---|---|
| Carga | primera lectura | esqueleto de tabla |
| Error | falla cualquiera de los tres listados | aviso de error con «reintentar»; ningún dato viejo |
| Vacío | lista sin elementos o filtro sin resultados | mensaje con «limpiar filtros»; invitación a pedir el primero si puede solicitar |
| Sin permiso | falta la opción `m-channels` | redirección a «sin permiso» (guard existente) |
| Solo lectura | falta `canRequest` o la firma no está disponible | datos visibles; alta, edición y habilitación deshabilitadas con el motivo |

## Parámetro de formato de fecha (configuración del portal)

| Parámetro | Tipo | Valor | Uso |
|---|---|---|---|
| `dateFormat` | `string` (patrón de `formatDate`) | `dd/MM/yyyy` | fechas sin hora |
| `dateTimeFormat` | `string` | `dd/MM/yyyy HH:mm` | fechas con hora |

Viven en `Environment` (los tres archivos de `src/environments/`) y se leen por `APP_CONFIG`. `DateFormatService.date(valor)` / `dateTime(valor)` aceptan `Date`, texto ISO o
`null` (devuelve `''`); además `parse(texto)` (texto con el formato configurado → `Date` o `null`), `toIsoDay(texto)` (→ `yyyy-MM-dd`, comparable con `<input type="date">`) y
`daysUntil(texto, hoy)` reemplazan a `parseDmy`, `dmyToIso` y `daysUntil` de `core/util/date.ts`. Los datos de dominio guardan las fechas como **ISO** (`updatedAt`, `createdAt`) o como texto ya formateado por el adaptador (`ChangeRequest.date` y
`expiresAt`, que arma el adaptador con el servicio); las plantillas nuevas formatean con el pipe.

## VersionCounts (versiones de flujo por canal y producto)

| Campo | Tipo | Regla |
|---|---|---|
| `channels` | `Record<string, number>` | código de canal → cantidad de versiones de flujo (suma de sus combinaciones) |
| `products` | `Record<string, number>` | código de producto → cantidad de versiones |

`ChannelsProductsApi.versionCounts()` puede devolver `null` si no se pudo obtener (sin permiso, error): la columna muestra «—» y no se ofrece «Solicitar eliminar». Un código sin combinaciones
tiene 0 versiones. Las acciones por fila salen de `enabled` y de las versiones (research R-13).

## Modal de alta y edición

| Campo | Alta | Edición |
|---|---|---|
| Código | editable (1 a 4 dígitos, único) | bloqueado |
| Nombre | obligatorio, hasta 100 caracteres | obligatorio, hasta 100 caracteres |
| Habilitado | casilla, por defecto sí | casilla con el valor vigente |
| Comentario para el aprobador | opcional, hasta 500 caracteres | opcional, hasta 500 caracteres |
| Solicitud | `CREATE` con `{ name, active }` | `UPDATE` con `{ name, active }` |

El formulario se abre como **panel lateral** (research R-14).
