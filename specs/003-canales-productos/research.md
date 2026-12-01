# Research: Maestros — Canales y productos

**Spec**: [spec.md](spec.md) · **Fecha**: 2026-12-01

Fuentes: `ba-motor-credito-backend/docs/contratos/admin.openapi.yaml` 1.5.0, `specs/007-admin-configuracion/` (contratos y modelo de datos) y el código de
`Ec.Fin.BancoAmazonas.Creditos.MotorDecision.Admin.Application` (handlers de `CHANNEL`, `PRODUCT` y `CHANNEL_PRODUCT`). No hay `NEEDS CLARIFICATION` abiertos.

## R-1 · Una API por recurso en vez del `GET /masters`

- **Decisión**: nueva `ChannelsProductsApi` con `channels()`, `products()` y `channelProducts()`, cada una contra su ruta (`/channels`, `/products`,
  `/channel-products`). `MastersApi.snapshot()` (`GET /masters`) se queda solo para las otras cuatro secciones de Maestros, que aún usan simuladores.
- **Por qué**: el backend **no tiene** `/masters`; ofrece un listado por recurso. El prototipo asumía un solo `snapshot` (contrato propuesto que nunca
  existió).
- **Alternativas**: armar el `snapshot` en el adaptador llamando a todos los listados (incluye acciones, parámetros, catálogos y roles, fuera de esta
  spec, y 4 de ellos no tienen aún mapeo) — descartado por alcance.

## R-2 · Listados paginados: se traen todas las páginas

- **Decisión**: el adaptador pide `?page=N&pageSize=200&sort=code` hasta cubrir `total` y entrega la lista completa; el filtro y la paginación de la
  tabla son del navegador.
- **Por qué**: el contrato pagina (máximo 200 por página) y hay decenas de canales y productos (spec, Assumptions). Un solo mecanismo para los tres
  listados y para `/change-requests`.
- **Alternativas**: paginar en el servidor desde la tabla — innecesario con este volumen y complica la matriz, que necesita todo.

## R-3 · Cuerpo de la solicitud: sin comentario

- **Decisión**: `POST /change-requests` recibe solo `{ entityType, entityKey, operation, proposedValue }` (`ChangeRequestInput`). **El contrato no tiene
  comentario al crear**; el comentario existe solo al rechazar (`decisionComment`). El formulario de alta y de edición no pide comentario.
- **Por qué**: el prototipo pedía un comentario que el servicio no guarda. Mandarlo sería ignorado o rechazado.
- **Efecto en la spec**: se corrige la historia 2 (escenario 1) y el supuesto del comentario.

| Acción en pantalla | `entityType` | `entityKey` | `operation` | `proposedValue` |
|---|---|---|---|---|
| Alta de canal | `CHANNEL` | código (`1`) | `CREATE` | `{ "name": "…", "active": true }` |
| Alta de producto | `PRODUCT` | código | `CREATE` | `{ "name": "…", "active": true }` |
| Cambio de nombre | `CHANNEL` / `PRODUCT` | código | `UPDATE` | `{ "name": "…", "active": <vigente> }` |
| Habilitar / deshabilitar | `CHANNEL` / `PRODUCT` | código | `ENABLE` / `DISABLE` | `null` |
| Habilitar combinación que no existe | `CHANNEL_PRODUCT` | `canal/producto` (`1/2`) | `CREATE` | `{ "active": true }` |
| Habilitar / deshabilitar combinación existente | `CHANNEL_PRODUCT` | `canal/producto` | `ENABLE` / `DISABLE` | `null` |

`DELETE` no se usa: el servicio lo rechaza para canales y productos (`BA-CRE-4302` con versiones de flujo; sin ellas igual solo se deshabilita).

## R-4 · Campos de los listados

- **Decisión**: canal y producto llegan como `{ code, name, active, rowVersion, createdBy, createdAt, updatedBy, updatedAt }` y la combinación como
  `{ channelCode, productCode, active, rowVersion, … }`, tomados de los registros del backend (`MasterCodeRecord`, `ChannelProductRecord`). El OpenAPI
  los declara abiertos (`additionalProperties`); **se confirmaron contra el servicio de dev el 2026-12-01** (canal `1 Solicitudes Web`, producto `1 Auto Plan`, combinación `1/1`, todos con `active: true`, `rowVersion: 1` y auditoría del usuario `system`). Las fechas llegan ISO con zona (`2026-11-28T02:19:48.754939+00:00`) y `pageSize` por defecto es 50, por eso el adaptador pide 200.
- **Por qué**: el contrato no fija los nombres; el código del backend sí, y la respuesta real lo confirma.
- **Columna «Versiones»**: se quita; el servicio no devuelve ese conteo y, sin eliminar, ya no decide ninguna acción.

## R-5 · Detección de lo pendiente por tipo y clave

- **Decisión**: `ChangeRequestsStore.pendingOf(entityType, entityKey)` busca entre las solicitudes `PENDING`. El adaptador de `GET /change-requests`
  mapea la respuesta real (envoltura paginada, `id` numérico, estados en código, fechas ISO) al modelo del portal y conserva `entityType`,
  `entityKey` y `operation`.
- **Por qué**: el prototipo comparaba el texto mostrado (`"1 Solicitudes Web"`), que el servicio no devuelve. Arregla de raíz el fallo que rompía el
  portal con la respuesta real (T044 de la spec 002 solo lo contuvo).
- **Alcance**: lo necesario para crear y reconocer pendientes. `list(filter?)` acepta el estado y el almacén pide solo `status=PENDING`; mientras «Solicitudes de
  cambio» no tenga su spec, esa pantalla y la bandeja «Puedo aprobar» ven solo pendientes con el servicio real (se anota en `docs/MIGRATION.md`). Aprobar, rechazar y cancelar siguen sin mapear (spec de «Solicitudes de cambio»,
  FR-015).

## R-6 · Combinación: `CREATE` o `ENABLE`

- **Decisión**: la matriz conoce tres estados por celda —no existe, existe habilitada, existe deshabilitada— y elige la operación: `CREATE` si no existe,
  `ENABLE` si está deshabilitada, `DISABLE` si está habilitada.
- **Por qué**: el servicio valida `CREATE` contra duplicado (`entityKey` ya existe) y `ENABLE`/`DISABLE` contra inexistente.
- **Alternativas**: pedir siempre `UPDATE` con `active` — el servicio lo acepta solo si existe; no cubre el alta.

## R-7 · Errores del servicio

- **Decisión**: `errorMessageKey` ya traduce por código (spec 002). Se agregan los de esta pantalla: `BA-CRE-3512` (409, solicitud pendiente sobre el elemento),
  `BA-CRE-3511` (409, el elemento cambió), `BA-CRE-1201` con `details[].field` (validación; ya existe), `BA-CRE-5002` (503, ya existe).
  - **`BA-CRE-3512`** no abre el diálogo global de conflicto (el interceptor lo exceptúa, como hace con `BA-SEC-ALREADY-ENROLLED` en la spec 002): el diálogo global
    tiene un texto fijo («otro usuario modificó el elemento») que no distingue «ya hay una solicitud pendiente». El mensaje lo muestra quien pidió el cambio: el
    formulario, o el aviso de error si fue una confirmación.
  - **`BA-CRE-3511`** sí abre el diálogo global (su texto es exacto).
  - En ambos `409`, `ChannelsProductsRequests` vuelve a cargar listados y pendientes: el botón «Recargar» del diálogo solo re-navega a la misma ruta y esta pantalla
    carga en `ngOnInit`, no en un *loader*, así que no se recargaría sola.
- **Por qué**: cumple FR-012 y la edge case de la solicitud duplicada con un mensaje exacto y datos al día.
- **Alternativas**: parametrizar el diálogo global con el texto — toca una pieza compartida por todas las pantallas; descartado.

## R-8 · Estructura de componentes y carpetas

- **Decisión**: la sección se mueve a `features/masters/channels-products/` con sus componentes en cuatro archivos (P-II) y esa carpeta entra en
  `STRUCTURE_DIRS`. `masters-page.ts`, `master-grid`, `master-form-dialog` y las otras cuatro secciones **no se tocan**.
- **Por qué**: `features/masters/` completa no puede entrar a la regla mientras las demás secciones sigan con plantilla en línea (se migran en sus
  specs). Una subcarpeta propia permite cumplir ahora sin ampliar el alcance.
- **Alternativas**: migrar toda `features/masters/` — descartado: cinco pantallas en una spec.
- **Excepción que se cierra migrando**: esta spec toca `layout/dialogs/user-info-dialog.ts` (fecha de sesión, R-12), que tiene la plantilla en línea. Para no dejar un
  componente tocado fuera de P-II, se migra a cuatro archivos junto con `theme-dialog.ts` (misma carpeta) y `layout/dialogs` entra a `STRUCTURE_DIRS`.

## R-9 · Marca «cambio pendiente» sin enlace

- **Decisión**: componente `ui-pending-mark` en `shared/ui/data/` (reutilizable por las specs de Acciones, Parámetros y Catálogos): una marca con
  etiqueta accesible; al pasar el cursor o enfocarla muestra número de solicitud, solicitante y fecha. Sin ruta a Solicitudes.
- **Por qué**: decisión de la sesión de clarificación (FR-010); las demás pantallas de Maestros la necesitarán igual.
- **Alternativas**: enlace a `/requests` — descartado: esa pantalla no funciona aún con el backend real.

## R-10 · Simulador

- **Decisión**: `MockChannelsProductsApi` lee los mismos canales, productos y combinaciones del `MockMastersApi` (se exportan sus constantes). Crear una
  solicitud agrega una pendiente al simulador **sin** cambiar lo vigente, como el servicio real. Los datos del simulador incluyen una combinación
  deshabilitada y una que nunca existió para cubrir los tres estados de R-6.
- **Por qué**: las pruebas y la demo cubren los mismos casos que el servicio.

## R-11 · Permisos

- **Decisión**: ver = opción `m-channels` (ya existe en `nav.config.ts` y en el catálogo de 12 claves); pedir cambios = capacidad `canRequest` y
  `!keyUnavailable()`, igual que hoy en `MasterRequests.canEdit`. Se calcula en la sección con `AuthService` y `SystemStatusStore`; no se usa
  `MasterRequests` (vive en la carpeta de las secciones heredadas).
- **Por qué**: P-VI: el portal no inventa permisos y el backend decide.

## R-12 · Formato de fecha como parámetro de configuración

- **Situación hoy**: el portal ya muestra dd/MM/yyyy, pero escrito a mano: `core/util/date.ts` (`formatDmy`, `formatDmyHm`) lo repite en cada adaptador y simulador, y
  `layout/dialogs/user-info-dialog.ts` muestra el inicio de sesión con `toLocaleString` (otro formato). No hay un solo lugar donde cambiarlo.
- **Decisión**: dos parámetros en la configuración del portal (`Environment`, por entorno): `dateFormat: 'dd/MM/yyyy'` y `dateTimeFormat: 'dd/MM/yyyy HH:mm'`.
  Un servicio `DateFormatService` (`core/config`) los lee de `APP_CONFIG` y expone `date(valor)` y `dateTime(valor)`; un pipe `appDate` / `appDateTime` lo usa en las
  plantillas. Aplican `formatDate` de `@angular/common` (sin dependencias nuevas) con el idioma base: los formatos son solo numéricos, no hace falta registrar datos de idioma.
- **Alcance: toda la aplicación** (FR-016). Se sustituyen: el formato en los adaptadores (`http-audit-security.ts`, `http-change-requests.ts`) y en los simuladores (`mock-apis`,
  `mock-audit`, `mock-flows`, `mock-security`); las lecturas de fechas de texto (`parseDmy`, `dmyToIso`, `daysUntil`, usadas por los filtros de los simuladores, la bandeja «Puedo aprobar»
  y «Solicitudes») que pasan a `DateFormatService.parse`, `toIsoDay` y `daysUntil`; y el inicio de sesión del cuadro de información. Luego `formatDmy`, `formatDmyHm`, `parseDmy`,
  `dmyToIso` y `daysUntil` se quitan de `core/util/date.ts` (queda `addDays`). Los textos de fecha **sembrados** en los datos de demostración de los simuladores
  (`mock-data`, `mock-history.data`) son datos y se dejan en dd/MM/yyyy.
- **Zona horaria**: las fechas ISO del servicio (con zona) se muestran en la hora local del navegador, como hoy.
- **Por qué no el parámetro `FORMATO_FECHA` de Maestros → Parámetros**: ese parámetro es del motor (formato de fecha que acepta en las solicitudes de evaluación, por canal y producto), no
  de presentación del portal; mezclarlos cambiaría el comportamiento del motor al cambiar lo que se ve.
- **Alternativas**: (a) dejar `formatDmy` fijo — es lo que se pide quitar; (b) un parámetro del backend — no existe ese servicio y el formato de presentación es del portal; (c) el idioma del
  navegador (`toLocaleDateString`) — da formatos distintos por equipo, incumple el pedido.
