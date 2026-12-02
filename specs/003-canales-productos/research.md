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

- **Decisión**: `POST /change-requests` recibe `{ entityType, entityKey, operation, proposedValue }` (`ChangeRequestInput`). **El contrato todavía no tiene comentario al crear**; solo existe al rechazar (`decisionComment`). El formulario **sí lo pide** (como el prototipo) y lo envía como `comment` **solo si `features.requestComment` está activo**; mientras no, avisa que no se guarda. Se pidió al backend la spec `012-comentario-solicitud-cambio`.
- **Por qué**: el prototipo pide un comentario que el servicio aún no guarda; mandarlo antes de tiempo podría perderse o rechazarse, y esconder el campo no sigue al prototipo.
- **Efecto en la spec**: el comentario vuelve al formulario (R-14) y a los supuestos.

| Acción en pantalla | `entityType` | `entityKey` | `operation` | `proposedValue` |
|---|---|---|---|---|
| Alta de canal | `CHANNEL` | código (`1`) | `CREATE` | `{ "name": "…", "active": <Habilitado> }` |
| Alta de producto | `PRODUCT` | código | `CREATE` | `{ "name": "…", "active": <Habilitado> }` |
| Cambio de nombre o de «Habilitado» (Editar) | `CHANNEL` / `PRODUCT` | código | `UPDATE` | `{ "name": "…", "active": <Habilitado> }` |
| Habilitar / deshabilitar | `CHANNEL` / `PRODUCT` | código | `ENABLE` / `DISABLE` | `null` |
| Habilitar combinación que no existe | `CHANNEL_PRODUCT` | `canal/producto` (`1/2`) | `CREATE` | `{ "active": true }` |
| Habilitar / deshabilitar combinación existente | `CHANNEL_PRODUCT` | `canal/producto` | `ENABLE` / `DISABLE` | `null` |

`DELETE` no se usa: el servicio lo rechaza para canales y productos (`BA-CRE-4302` con versiones de flujo; sin ellas igual solo se deshabilita).

## R-4 · Campos de los listados

- **Decisión**: canal y producto llegan como `{ code, name, active, rowVersion, createdBy, createdAt, updatedBy, updatedAt }` y la combinación como
  `{ channelCode, productCode, active, rowVersion, … }`, tomados de los registros del backend (`MasterCodeRecord`, `ChannelProductRecord`). El OpenAPI
  los declara abiertos (`additionalProperties`); **se confirmaron contra el servicio de dev el 2026-12-01** (canal `1 Solicitudes Web`, producto `1 Auto Plan`, combinación `1/1`, todos con `active: true`, `rowVersion: 1` y auditoría del usuario `system`). Las fechas llegan ISO con zona (`2026-11-28T02:19:48.754939+00:00`) y `pageSize` por defecto es 50, por eso el adaptador pide 200.
- **Por qué**: el contrato no fija los nombres; el código del backend sí, y la respuesta real lo confirma.
- **Columna «Versiones»**: el listado no la trae; se calcula (R-13).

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

- **Decisión**: `errorMessageKey` ya traduce por código (spec 002). Se agrega el de esta pantalla: `BA-CRE-3512` (409, solicitud pendiente sobre el elemento);
  `BA-CRE-3511` (409, el elemento cambió) conserva el texto de conflicto que ya existe (`sec.error.conflict`), porque también lo usan usuarios y perfiles; `BA-CRE-1201` con `details[].field` (validación; ya existe), `BA-CRE-5002` (503, ya existe).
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

## R-13 · Alineación con el prototipo (2026-12-01)

Se comparó la pantalla con el prototipo de diseño. Decisiones:

- **Versiones**: `ChannelsProductsApi.versionCounts()` devuelve `{ channels, products }` con el número de versiones de flujo de cada código. El adaptador HTTP llama a
  `GET /flows/{canal}/{producto}` por cada combinación (`data.versions`, todas las versiones sin importar su estado) y suma por canal y por producto; si una llamada falla
  (por ejemplo `403` sin permiso de Flujos), el conteo queda en `null` («—») y no se ofrece «Solicitar eliminar». El simulador toma los conteos de sus datos. El almacén los carga
  junto con los listados sin bloquear la pantalla.
- **Acciones por fila (como el prototipo)**: habilitado con versiones → Editar y Solicitar deshabilitar; habilitado sin versiones → Editar y Solicitar eliminar; deshabilitado → Editar,
  Solicitar eliminar (solo sin versiones) y Solicitar habilitar. Un elemento habilitado sin versiones se deshabilita desde «Editar» (casilla «Habilitado»).
- **«Solicitar eliminar»**: el servicio no permite eliminar (`DELETE` se rechaza siempre: con versiones `BA-CRE-4302`, sin ellas operación inválida). Se muestra como en el prototipo pero
  abre un aviso «en construcción» y no crea solicitud.
- **Modal de alta y edición**: aviso azul «El cambio no rige hasta que otro aprobador lo apruebe.», código (bloqueado al editar), nombre y casilla «Habilitado», y el botón «Crear solicitud de
  cambio». Editar pide `UPDATE` con `{ name, active }` (el servicio lo acepta junto); el alta pide `CREATE` con `{ name, active }`. El «Comentario para el aprobador» se pide, pero solo viaja con `features.requestComment` (R-3, R-14).
- **Aspecto**: filtro compacto («Filtrar», «Todos los estados», «N registros vigentes»), pie «Mostrando a–b de n», columna Acciones alineada a la derecha, marca «Cambio pendiente · N» sin enlace,
  encabezados de fila de la matriz en texto normal y celdas de elementos deshabilitados atenuadas.

## R-14 · Panel lateral y comentario (2026-12-01)

- **Panel lateral**: el prototipo abre «Editar» y «+ Canal» como un **panel pegado a la derecha, a todo el alto**, con entrada desde la derecha, encabezado (tipo y título) y pie
  («Cancelar» y «Crear solicitud de cambio») fijos y el cuerpo con scroll propio. `ModalService.open` gana `side: 'right'` (posición global a la derecha y arriba, alto `100dvh`, clase
  `ui-sheet-panel`) y `ui-modal-frame` gana `[sheet]="true"` (sin relleno ni esquinas de plano, cabecera y pie con borde); los estilos del overlay quitan el relleno y los márgenes del panel y usan
  la animación `ui-sheet-in` que ya existía. Sirve a cualquier pantalla que lo necesite.
- **Comentario**: campo opcional de hasta 500 caracteres (el límite que propone la spec 012 del backend). Se envía como `comment` dentro de la solicitud solo si tiene texto y
  `features.requestComment` está activo (**activo desde el 2026-12-01**, porque el backend ya implementa la spec 012); con el parámetro apagado se avisa «Por ahora el comentario no se guarda: el servicio todavía no lo admite.». Los simuladores sí lo guardan.
- **Backend**: `ba-motor-credito-backend/specs/012-comentario-solicitud-cambio/spec.md` (nuevo `requestComment` en la solicitud, `admin.openapi.yaml` 1.6.0, aditivo y retrocompatible).
