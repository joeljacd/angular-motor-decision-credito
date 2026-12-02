# Feature Specification: Maestros — Canales y productos

**Feature Branch**: `003-canales-productos`

**Created**: 2026-12-01

**Status**: Draft

**Input**: «El spec 3 es la pantalla de canales y productos con sus 3 secciones.» La pantalla ya existe como prototipo con datos simulados
(menú «Maestros · Canales y productos»); esta spec fija qué debe hacer contra el backend real y deja sus componentes con los cuatro archivos y sus
pruebas.

Las **tres secciones** son pestañas de la misma pantalla:

1. **Canales**: los canales por los que llegan las solicitudes de crédito (por ejemplo `1 Solicitudes Web`).
2. **Productos**: los productos de crédito (por ejemplo `1 Auto Plan`).
3. **Canal–producto**: la matriz de combinaciones habilitadas; solo una combinación habilitada puede tener un flujo de reglas.

Ningún cambio rige de inmediato: cada alta, edición, habilitación o deshabilitación se registra como **solicitud de cambio** que aprueba otra
persona (regla del motor, spec 007 del backend, FR-047 a FR-049). Depende de `001-login` (sesión y capacidad *Solicitar*) y del contrato
`ba-motor-credito-backend/docs/contratos/admin.openapi.yaml` 1.5.0 (`/channels`, `/products`, `/channel-products` y `/change-requests`).

## Clarifications

### Session 2026-12-01

- Q: ¿Esta spec incluye aprobar, rechazar y cancelar las solicitudes, o solo crearlas? → A: **Solo crearlas** y mostrar cuáles están pendientes (FR-015). Aprobar, rechazar y cancelar quedan para la spec de «Solicitudes de cambio», que sirve a todos los maestros.
- Q: ¿Qué hace «Cambio pendiente» si la pantalla de Solicitudes aún no funciona con el backend real? → A: **Es una marca sin enlace** que, al pasar el cursor o enfocarla con el teclado, muestra el número de la solicitud, quién la pidió y la fecha (FR-010). El enlace a Solicitudes se agrega en su propia spec.

- Q: ¿Qué formato de fecha muestra el aplicativo y de dónde sale? → A: **dd/MM/yyyy** (con hora, dd/MM/yyyy HH:mm), tomado de un **parámetro de configuración** del portal y no escrito a mano en cada pantalla (FR-016).

### Session 2026-12-01 (comparación con el prototipo)

- Q: ¿Se agrega la columna «Versiones» del prototipo? → A: **Sí, calculada**: el adaptador suma las versiones de cada combinación con `GET /flows/{canal}/{producto}` (una llamada por combinación); si no se puede obtener (sin permiso de Flujos o error), muestra «—» (FR-003).
- Q: ¿Qué se hace con «Solicitar eliminar» del prototipo? → A: **Se muestra como en el prototipo** (en los elementos sin versiones) pero **al pulsarlo abre un aviso «en construcción»** y no crea ninguna solicitud: el servicio todavía no permite eliminar (FR-009).
- Q: ¿El formulario de «Editar» y «+ Canal» sigue el del prototipo? → A: **Sí, y el prototipo lo abre como un panel lateral** que entra por la derecha (no como un modal centrado), con encabezado y pie fijos: aviso «no rige hasta que otro aprobador lo apruebe», código, nombre, **«Habilitado»**, **«Comentario para el aprobador»** y el botón «Crear solicitud de cambio» (FR-007).
- Q: ¿Se agrega el «Comentario para el aprobador» del prototipo si el servicio no lo guarda? → A: **Sí, el campo se agrega** y se pide al backend una **nueva spec** (`ba-motor-credito-backend/specs/012-comentario-solicitud-cambio`). El backend la está implementando, así que el portal **ya lo envía** (`features.requestComment = true` en los entornos); si el servicio no lo guardara todavía (parámetro en `false`), el portal lo muestra pero no lo envía y avisa debajo del campo (FR-007).
- Q: ¿Las acciones de la fila se unen o quedan separadas como el prototipo? → A: **Separadas, como el prototipo**: sin versiones se ofrece «Solicitar eliminar» (en construcción) y no «Solicitar deshabilitar»; el elemento habilitado sin versiones se deshabilita desde «Editar» (FR-009).
- Q: ¿Cómo se escribe el contador de la tabla? → A: «1 registro vigente» con uno y «N registros vigentes» en los demás casos, incluido el cero (FR-003).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultar canales, productos y combinaciones (Priority: P1)

Una persona con la opción «Canales y productos» abre la pantalla, cambia entre las tres pestañas y ve lo vigente: código, nombre y si está
habilitado, y en la matriz qué combinaciones canal–producto están habilitadas.

**Why this priority**: es la consulta base antes de configurar un flujo (¿qué canal y producto existen y están habilitados?) y no cambia nada.

**Independent Test**: con el servicio simulado de 3 canales, 4 productos y 5 combinaciones, recorrer las tres pestañas, filtrar y comprobar los
contadores de cada pestaña.

**Acceptance Scenarios**:

1. **Given** la pantalla abierta, **When** cargan los datos, **Then** ve un estado de carga y luego la pestaña «Canales» con código, nombre y
   habilitado, y cada pestaña muestra su total.
2. **Given** la pestaña «Productos», **When** la abre, **Then** ve la misma tabla para productos.
3. **Given** la pestaña «Canal–producto», **When** la abre, **Then** ve una matriz con los canales en filas y los productos en columnas, y cada
   celda indica si la combinación está habilitada.
4. **Given** un canal o un producto deshabilitado, **When** ve la matriz, **Then** su fila o columna aparece atenuada y sus celdas no se pueden
   cambiar, con el motivo al pasar el cursor.
5. **Given** un filtro por texto o por estado (habilitado / deshabilitado) en Canales o Productos, **When** filtra, **Then** ve solo las
   coincidencias (sin distinguir tildes ni mayúsculas) y el estado vacío con «limpiar filtros» si no hay ninguna.
6. **Given** un error al cargar, **When** ocurre, **Then** ve el mensaje de error con «reintentar» y ningún dato viejo.
7. **Given** una persona cuyo perfil no tiene la opción «Canales y productos», **When** navega a la pantalla, **Then** va a «sin permiso».

---

### User Story 2 - Pedir el alta o el cambio de un canal o un producto (Priority: P1)

Una persona con la capacidad *Solicitar* pide crear un canal o un producto nuevo, cambiar su nombre, o habilitarlo o deshabilitarlo. El cambio
queda como solicitud pendiente y la tabla sigue mostrando lo vigente hasta que otra persona lo apruebe.

**Why this priority**: es la única vía para que existan canales y productos nuevos en el motor.

**Independent Test**: en el simulador, pedir un alta, un cambio de nombre y una deshabilitación; comprobar el aviso «no rige hasta su
aprobación», la marca de «cambio pendiente» en la fila (con su detalle) y que el valor vigente no cambió.

**Acceptance Scenarios**:

1. **Given** la pestaña Canales (o Productos), **When** pulsa «+ Canal» (o «+ Producto»), llena código y nombre (y deja «Habilitado» como quiera) y envía,
   **Then** se crea una solicitud de alta, ve el aviso con el número de solicitud y la tabla no cambia todavía.
2. **Given** un código con letras, vacío o de más de 4 dígitos, **When** intenta enviar, **Then** el campo muestra «Código de 1 a 4 dígitos» y
   no se crea nada.
3. **Given** un código que ya existe en esa tabla **o** que ya tiene una solicitud de alta pendiente, **When** intenta enviar, **Then** el campo muestra
   «Ese código ya existe» y no se crea nada.
4. **Given** un nombre vacío o de más de 100 caracteres, **When** intenta enviar, **Then** el campo muestra el error y no se crea nada.
5. **Given** un canal existente, **When** elige «Editar», **Then** ve el panel lateral del prototipo y puede cambiar el nombre y «Habilitado» (el código no se edita), y al enviar «Crear solicitud de cambio» se crea una
   solicitud con el valor actual y el propuesto.
6. **Given** un canal habilitado, **When** elige «Solicitar deshabilitar» y confirma, **Then** se crea la solicitud; el diálogo explica que al
   aprobarse el motor deja de evaluar sus combinaciones.
7. **Given** un canal deshabilitado, **When** elige «Solicitar habilitar» y confirma, **Then** se crea la solicitud.
7b. **Given** un canal o producto **sin versiones**, **When** elige «Solicitar eliminar», **Then** ve un aviso de que la opción está en construcción y no se crea ninguna
   solicitud.
8. **Given** un elemento con una solicitud pendiente, **When** ve su fila, **Then** aparece la marca «cambio pendiente» (sin enlace) que, al pasar el
   cursor o enfocarla con el teclado, muestra el número de la solicitud, quién la pidió y la fecha; sus acciones de cambio están deshabilitadas con
   ese motivo.
9. **Given** una persona sin la capacidad *Solicitar* (o con el sistema de firma no disponible), **When** abre la pantalla, **Then** ve los datos
   pero los botones de alta, edición y habilitación están deshabilitados.

---

### User Story 3 - Pedir habilitar o deshabilitar una combinación canal–producto (Priority: P2)

Una persona con la capacidad *Solicitar* cambia una celda de la matriz para pedir que una combinación quede habilitada o deshabilitada.

**Why this priority**: habilita un canal–producto para abrir su flujo de reglas; depende de que existan los canales y productos (historia 2).

**Independent Test**: en el simulador, pedir habilitar una combinación que nunca existió, deshabilitar una habilitada y volver a habilitar una
deshabilitada; comprobar la solicitud creada en cada caso y la marca de pendiente en la celda.

**Acceptance Scenarios**:

1. **Given** una celda apagada de un canal y un producto habilitados, **When** la activa y confirma, **Then** se crea una solicitud para
   habilitar la combinación (alta si nunca existió, habilitación si existía deshabilitada) y la celda sigue apagada hasta la aprobación.
2. **Given** una celda encendida, **When** la apaga y confirma, **Then** se crea la solicitud de deshabilitar; el diálogo avisa que, si tiene un
   flujo vigente, el motor dejará de evaluarla al aprobarse.
3. **Given** una celda con solicitud pendiente, **When** la ve, **Then** muestra la misma marca «cambio pendiente» con su detalle y no se puede cambiar.
4. **Given** la persona cancela el diálogo de confirmación, **When** lo cierra, **Then** no se crea ninguna solicitud.

---

### Edge Cases

- **Solicitud duplicada**: si otra persona ya pidió un cambio sobre el mismo elemento y la pantalla aún no lo muestra, el servicio la rechaza; la
  persona ve el aviso «ya hay una solicitud pendiente sobre este elemento» en el mismo lugar donde pidió el cambio (sin el diálogo global de conflicto), la
  pantalla vuelve a cargar y la marca «cambio pendiente» aparece.
- **Elemento que cambió**: si el elemento cambió desde que se cargó la pantalla, se muestra el diálogo de conflicto con «recargar», la pantalla vuelve a
  cargar sus listados y solicitudes y no se pierde nada de lo vigente.
- **Sistema de firma no disponible**: el servicio no puede registrar la solicitud; la persona ve el aviso de llave no disponible y las acciones
  de cambio quedan deshabilitadas mientras dure.
- **Sesión vencida** durante el envío: se renueva sola (spec 001); si no se puede, vuelve al login sin crear la solicitud.
- **Eliminar**: el servicio todavía no permite eliminar canales ni productos (tengan o no versiones). «Solicitar eliminar» se muestra como en el prototipo, en los elementos sin versiones, pero abre un aviso «en construcción» y **no crea ninguna solicitud**; la baja efectiva es deshabilitar.
- **Matriz grande**: con más canales o productos de los que caben en pantalla, la matriz se desplaza sin que se pierdan los encabezados de canal
  y producto.
- **Lista vacía**: sin canales o sin productos, la pestaña muestra el estado vacío con la invitación a pedir el primero (si puede solicitar).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La pantalla MUST obtener canales, productos, combinaciones y solicitudes solo por las interfaces de datos del portal
  (implementación simulada y adaptador contra `{adminApiBaseUrl}`: `/channels`, `/products`, `/channel-products`, `/change-requests`);
  ningún componente llama al servicio directamente.
- **FR-002**: La pantalla MUST mostrar tres pestañas —Canales, Productos y Canal–producto— con el total de cada una, y recordar la pestaña
  activa mientras la persona navega dentro de la pantalla.
- **FR-003**: Canales y Productos MUST mostrar código, nombre, habilitado y **versiones** (cuántas versiones de flujo tiene; «—» si no se puede obtener), con filtro por texto (código o nombre, sin tildes ni mayúsculas) y
  por estado, el contador «1 registro vigente» / «N registros vigentes», paginación con «Mostrando a–b de n» y estados de carga, vacío y error con reintento.
- **FR-004**: La matriz MUST mostrar canales en filas y productos en columnas; cada celda indica si la combinación existe y está habilitada. Las
  celdas de un canal o producto deshabilitado se muestran atenuadas y no se pueden cambiar, con el motivo.
- **FR-005**: Ver la pantalla MUST requerir la opción de perfil «Canales y productos»; pedir cambios MUST requerir además la capacidad
  *Solicitar* y que el sistema de firma esté disponible. Sin ellas, las acciones de cambio se muestran deshabilitadas con el motivo.
- **FR-006**: Todo cambio MUST registrarse como solicitud de cambio, no aplicarse directo: alta (código, nombre, habilitado), cambio de nombre,
  habilitar y deshabilitar de canales y productos; y habilitar o deshabilitar una combinación. Tras crearla, la persona ve el número de
  solicitud y el aviso «no rige hasta su aprobación», y la tabla sigue mostrando lo vigente.
- **FR-007**: El alta MUST validar antes de enviar: código de 1 a 4 dígitos, único en su tabla y sin otra solicitud de alta pendiente con el mismo código; nombre obligatorio de hasta 100 caracteres. El
  código no se edita después del alta. El alta y la edición se hacen en un **panel lateral** que entra por la derecha, como el prototipo (encabezado y pie fijos): aviso de que no rige hasta que otro aprobador lo apruebe, código, nombre, «Habilitado» (por defecto sí en el alta), «Comentario para el aprobador» (opcional, hasta 500 caracteres) y el botón «Crear solicitud de cambio»; al editar, un cambio de nombre o de «Habilitado» se pide como una sola solicitud de cambio.
- **FR-008**: Habilitar una combinación que nunca existió MUST pedirse como alta de la combinación; si ya existe deshabilitada, como
  habilitación. Deshabilitar solo aplica a una combinación existente.
- **FR-009**: «Solicitar eliminar» MUST mostrarse como en el prototipo (elementos sin versiones: Editar y Solicitar eliminar, más «Solicitar habilitar» si están deshabilitados; con versiones: Editar y solicitar deshabilitar o habilitar) pero MUST NOT crear ninguna solicitud: abre un aviso «en construcción» porque el servicio todavía no permite eliminar.
- **FR-010**: Un elemento con solicitud pendiente MUST mostrar la marca «cambio pendiente» **sin enlace**, con el número de la solicitud, quién la pidió y la fecha al pasar el cursor o
  enfocarla con el teclado, y no permitir pedir otro cambio sobre él. La solicitud pendiente se identifica por el tipo de elemento y su clave (canal, producto o canal/producto), no por el texto mostrado.
- **FR-011**: Antes de crear una solicitud de habilitar o deshabilitar, la pantalla MUST pedir confirmación con un texto que explique el
  efecto al aprobarse.
- **FR-012**: Los errores del servicio MUST mostrarse con mensajes en el idioma de la persona: validación en el campo correspondiente;
  solicitud pendiente duplicada (`BA-CRE-3512`) como aviso propio en el lugar del cambio, sin el diálogo global de conflicto; elemento cambiado (`BA-CRE-3511`) como
  diálogo de conflicto con «recargar»; en ambos casos la pantalla vuelve a cargar listados y solicitudes; firma no disponible como aviso de llave; los demás con el
  mensaje genérico y reintento.
- **FR-013**: El adaptador de solicitudes de cambio MUST leer la respuesta real del servicio (envoltura, estados en código como `PENDING`) para
  saber qué está pendiente; una respuesta que no se pueda interpretar no MUST romper el resto del portal (T044 de la spec 002).
- **FR-014**: Cada componente de la pantalla MUST quedar en sus cuatro archivos (`.ts`, `.html`, estilos y `.spec.ts`), con textos en el
  diccionario de idiomas y accesible por teclado (pestañas, tabla, matriz con interruptores etiquetados por canal y producto).
- **FR-015**: La pantalla MUST limitarse a **crear** solicitudes y mostrar cuáles están pendientes. Aprobar, rechazar y cancelar NO son parte de
  esta spec: quedan para la spec de «Solicitudes de cambio», que sirve a todos los maestros. Hasta entonces, las solicitudes creadas desde el
  portal las decide otra persona por otra vía.

- **FR-016**: Toda fecha que muestre el aplicativo MUST usar el formato **dd/MM/yyyy** (con hora, **dd/MM/yyyy HH:mm**), tomado de un parámetro de
  configuración del portal y no escrito a mano en cada pantalla. Cambiar el parámetro cambia el formato de todas las fechas sin tocar los componentes.
  Las fechas se muestran en la hora local de la persona. Esta spec lo aplica **en todo el aplicativo**: se sustituyen los formatos y lecturas de fecha escritos a mano
  (adaptadores, simuladores, vencimientos y el cuadro de información de sesión) por el servicio de formato.

### Key Entities

- **Canal**: código numérico de 1 a 4 dígitos (identificador), nombre (hasta 100 caracteres) y habilitado. Datos de auditoría: quién y cuándo
  lo creó y lo cambió por última vez.
- **Producto**: los mismos campos que el canal, en su propia tabla.
- **Combinación canal–producto**: un canal y un producto existentes, y si está habilitada. Su clave es «canal/producto» (por ejemplo `1/1`).
- **Solicitud de cambio**: tipo de elemento (canal, producto o canal–producto), clave del elemento, operación (alta, cambio, habilitar,
  deshabilitar), valor actual y propuesto, solicitante, fecha, vencimiento y estado (pendiente, aprobada, rechazada, cancelada,
  vencida). Solo puede haber una pendiente por elemento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una persona encuentra un canal o producto por código o nombre y sabe si está habilitado en menos de 10 segundos desde que abre la
  pantalla (verificación manual con una persona, quickstart §2).
- **SC-002**: Pedir el alta de un canal o un producto toma menos de 1 minuto y 3 pasos (abrir el formulario, llenar, enviar; verificación manual, quickstart §2).
- **SC-003**: El 100 % de los cambios pedidos desde la pantalla quedan como solicitud pendiente y ninguno cambia lo vigente antes de su
  aprobación.
- **SC-004**: El 100 % de los elementos con solicitud pendiente muestran la marca y no admiten una segunda solicitud desde la pantalla.
- **SC-005**: Ninguna acción de la pantalla elimina un canal o un producto ni crea una solicitud de baja: «Solicitar eliminar» solo muestra el aviso «en construcción».
- **SC-006**: Las tres pestañas y la matriz se pueden recorrer y operar solo con el teclado, y cada interruptor se anuncia con su canal y su
  producto.

## Assumptions

- El parámetro de formato de fecha es una configuración del propio portal (por entorno), **no** el parámetro `FORMATO_FECHA` de Maestros → Parámetros, que fija el
  formato de fechas que el motor acepta en las solicitudes de evaluación. El valor del portal es dd/MM/yyyy.
- La opción de perfil es la que ya existe en el catálogo de 12 claves de la spec 002 para «Canales y productos»; esta spec no agrega claves.
- La columna «Versiones» se **calcula**: el listado de canales y productos no la trae, así que el adaptador suma las versiones de cada combinación (una llamada por combinación, solo al abrir la pantalla). Sin permiso de Flujos o con error, se muestra «—» y no se ofrece «Solicitar eliminar» (no se sabe si tiene versiones).
- Hay pocos canales y productos (decenas, no miles): la pantalla trae todas las páginas del listado y filtra en el navegador.
- El **«Comentario para el aprobador»** se pide en el formulario (opcional, hasta 500 caracteres), pero el servicio todavía no lo guarda (`POST /change-requests` no tiene ese campo; solo existe `decisionComment` al rechazar). Se pidió al backend la spec `012-comentario-solicitud-cambio`; el portal **ya lo envía** (`features.requestComment = true`); con el parámetro en `false` no lo envía y avisa debajo del campo.
- El formulario de alta propone «habilitado» encendido; el servicio lo toma como habilitado si no se indica.
- Las otras secciones de Maestros (Acciones, Parámetros, Catálogos y Roles) comparten la base de formularios y solicitudes; esta spec puede
  ajustar esa base, pero sus pantallas se especifican aparte.
- Desde la spec 002, la sección «Roles» de Maestros está retirada del catálogo (`m-roles`); esta spec no la toca.
