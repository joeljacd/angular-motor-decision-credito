# Data Model: Maestros — Acciones

Modelo del portal (TypeScript) y su correspondencia con el servicio (`admin.openapi.yaml` 1.7.0).

## ActionMaster (acción)

| Campo del portal | Campo del servicio | Regla |
|---|---|---|
| `code: string` | `code` | 1 a 5 caracteres `A–Z` o `0–9`; clave; no cambia al editar |
| `name: string` | `name` | obligatorio, hasta 100 caracteres |
| `severity: number` | `severity` | entero de 1 a 32 767, **único** entre acciones (`BA-CRE-1220`) |
| `color: ActionColor` | `color` | `green` ↔ `VERDE`, `yellow` ↔ `AMARILLO`, `red` ↔ `ROJO`, `gray` ↔ `GRIS`; otro valor se muestra gris |
| `stops: boolean` | `stopsEvaluation` | detiene la evaluación |
| `active: boolean` | `active` | activa o inactiva |
| `rowVersion`, `updatedBy`, `updatedAt`, `createdBy`, `createdAt` | igual | auditoría; fechas con el formato configurable (spec 003) |

Orden de la tabla: `severity` ascendente. Filtros: texto (código o nombre) y estado.

## ActionUsage (uso de una acción)

| Campo del portal | Campo del servicio | Notas |
|---|---|---|
| `policyCode: string` | `policyCode` | por ejemplo `PA-001A` |
| `result: 'PASS' \| 'FAIL' \| 'MISSING'` | `result` | rótulo: «Cumple», «No cumple», «Dato faltante» |
| `channelCode`, `productCode` | `channelCode`, `productCode` | |
| `flowVersion: number` | `flowVersion` | |
| `flowStatus: 'DRAFT' \| 'PUBLISHED'` | `flowStatus` | rótulo: «Borrador», «Publicada» |

Lista vacía = la acción se puede desactivar. Es una foto del momento (el servicio revalida al solicitar y al aprobar).

## Solicitud de cambio de acción (`EntityChange`)

| Operación | Cuándo | `proposedValue` |
|---|---|---|
| `CREATE` | «+ Acción» | `{ name, severity, color: 'VERDE', stopsEvaluation, active }` |
| `UPDATE` | «Editar» (incluye reactivar y quitar «Activa») | igual, con los valores del formulario |
| `DISABLE` | «Desactivar» sin uso | `null` |
| `comment` | cualquiera | solo si tiene texto y `features.requestComment` está activo |

`entityType = ACTION`, `entityKey = code`. `ENABLE` existe en el servicio pero esta pantalla no lo usa (R-4). `DELETE` no se ofrece (FR-011).

## Errores

| Código | HTTP | Qué muestra la pantalla |
|---|---|---|
| `BA-CRE-1220` | 400 | error en el campo severidad |
| `BA-CRE-1211` | 400 | error en el campo código («Esa letra ya está en uso» → «Ese código ya existe») |
| `BA-CRE-4302` | 422 | aviso «No se puede desactivar X» con `policies` del detalle |
| `BA-CRE-3512` | 409 | aviso de solicitud pendiente (clave `cp.error.pending`) |
| `BA-CRE-3511` | 409 | conflicto de versión (diálogo global) y recarga |
| 401 / 403 / 404 | — | avisos generales del portal; 404 de `/usage` = la acción ya no existe: recarga |

## Estados de la pantalla

`loading` → `ready` (con o sin filas) | `error` (reintentar). Una fila tiene `pending` si `ChangeRequestsStore.pendingOf('ACTION', code)` devuelve algo.
