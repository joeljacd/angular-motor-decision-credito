# Feature Specification: Maestros — Acciones

**Feature Branch**: `004-acciones`

**Created**: 2026-12-01

**Status**: Draft

**Input**: «Quiero crear el spec para la pantalla de Acciones; revisa con el prototipo que esté bien y si el backend cuenta con los servicios.»
La pantalla ya existe como prototipo con datos simulados (menú «Maestros · Acciones»). Esta spec fija qué debe hacer contra el backend real, qué
diferencias hay con el prototipo de diseño y qué le falta al servicio.

Una **acción** es el resultado que devuelve una política (por ejemplo `C · COBIS`, `E · ECA`, `B · Solicitud bloqueada`, `R · Rechazo total`).
Cada acción tiene una **severidad única** (la mayor prevalece al combinar resultados), un **color** y una marca **«Detiene»** que corta la evaluación.

Ningún cambio rige de inmediato: cada alta, edición o desactivación se registra como **solicitud de cambio** que aprueba otra persona (spec 007 del
backend, FR-021, FR-022 y FR-047). Depende de `001-login` (sesión y capacidad *Solicitar*), de `003-canales-productos` (marca de cambio pendiente,
panel lateral, formato de fecha configurable, comentario para el aprobador) y del contrato `ba-motor-credito-backend/docs/contratos/admin.openapi.yaml`
(`/actions`, `/actions/{code}/usage` y `/change-requests`).

## Revisión contra el prototipo y contra el backend (2026-12-01)

**Servicios del backend**

| Necesidad de la pantalla | Servicio | Estado |
|---|---|---|
| Listar acciones | `GET /api/v1/admin/actions` (paginado, `pageSize` ≤ 200) | **Existe.** Devuelve `code`, `name`, `severity`, `color`, `stopsEvaluation`, `active`, `rowVersion` y los campos de auditoría. |
| Pedir alta, cambio, activar o desactivar | `POST /api/v1/admin/change-requests` con `entityType = ACTION` y `operation` `CREATE` / `UPDATE` / `DISABLE` | **Existe** (el servicio admite también `ENABLE`, que esta pantalla no usa: reactivar es un `UPDATE` con «Activa»). La clave es el código; el valor propuesto es `{ name, severity, color, stopsEvaluation, active }`. |
| Comentario para el aprobador | campo `comment` de la solicitud | **Existe** (spec 012 del backend, ya en el contrato). |
| Severidad repetida | error `BA-CRE-1220` con `details[].field = severity` | **Existe.** |
| Dónde se usa una acción, antes de pedir el cambio | `GET /api/v1/admin/actions/{code}/usage` (paginado; contrato 1.7.0, spec 014 del backend) | **Existe.** Por política: `policyCode`, `result` (`PASS` / `FAIL` / `MISSING`), `channelCode`, `productCode`, `flowVersion`, `flowStatus` (`DRAFT` / `PUBLISHED`). Código inexistente: 404. |
| Acción en uso al desactivar | error `BA-CRE-4302` con el detalle `policies` | **Existe** y se conserva como respaldo: el servicio vuelve a evaluar la regla al solicitar y al aprobar. |
| Ya hay una solicitud pendiente / datos desactualizados | `BA-CRE-3512` / `BA-CRE-3511` | **Existe** (ya resuelto en la spec 003). |
| Eliminar una acción | `operation = DELETE` (solo si no está en uso) | **Existe en el servicio**, pero el prototipo no ofrece eliminar acciones: queda fuera (FR-011). |
| Listado completo de «Maestros» (`GET /masters`) | — | **No existe.** La pantalla actual lo usa y por eso en dev muestra «No fue posible cargar los maestros»; se reemplaza por `GET /actions` (FR-001). |

**Diferencias entre el prototipo y el servicio**

| # | Prototipo | Servicio | Decisión de esta spec |
|---|---|---|---|
| G1 | Al pulsar «Desactivar» lista de inmediato las políticas donde se usa la acción. | Ahora existe la consulta de uso (spec 014). | El portal consulta el uso **antes** de pedir el cambio y muestra la lista como el prototipo; si el servicio igual rechaza con `4302`, muestra el mismo aviso (FR-008). |
| G2 | Código: **una letra** mayúscula. | Código de **1 a 5 caracteres**, letras mayúsculas o dígitos. | Manda el servicio: 1 a 5, `A–Z` y `0–9` (FR-005). |
| G3 | Severidad: entero de 1 a 999. | Entero de 1 a 32 767. | Manda el servicio (FR-005). |
| G4 | Color: `verde`, `amarillo`, `rojo`, `gris`. | `VERDE`, `AMARILLO`, `ROJO`, `GRIS` en mayúscula. | El portal muestra los nombres en español y envía el valor del servicio (FR-005). |
| G5 | Una acción inactiva solo muestra «Editar»; el formulario tiene la casilla «Activa». | Admite `ENABLE`, pero también `UPDATE` con `active`. | Se mantiene el prototipo: se reactiva desde «Editar» con la casilla «Activa», que envía `UPDATE` (FR-007). |
| G6 | El nombre no tiene límite. | Hasta 100 caracteres. | Manda el servicio (FR-005). |

## Clarifications

### Session 2026-12-01

- Q: ¿Qué servicio alimenta la pantalla? → A: `GET /actions` paginado; ya no se usa el listado de Maestros (FR-001).
- Q: ¿Se agrega al backend una consulta de uso de la acción? → A: **Sí, ya está aplicada** (`GET /actions/{code}/usage`, contrato 1.7.0, spec 014 del backend); el portal la usa antes de pedir la desactivación (FR-008).
- Q: ¿Una acción inactiva tiene un botón propio «Activar»? → A: **No, como el prototipo**: se reactiva desde «Editar» con la casilla «Activa» (FR-007).
- Q: ¿Se ofrece eliminar una acción? → A: **No**: el prototipo no lo muestra; el servicio sí lo permite, pero se deja para una spec posterior (FR-011).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultar las acciones vigentes (Priority: P1)

Una persona con la opción «Acciones» abre la pantalla y ve la tabla de acciones: acción (código y nombre), severidad, color, si detiene la
evaluación y si está activa. Puede filtrar por texto y por estado, y ve cuáles tienen un cambio pendiente.

**Why this priority**: es la consulta base antes de armar una política (¿qué resultados existen y cuál prevalece?) y no cambia nada.

**Independent Test**: con el servicio simulado de 5 acciones (una inactiva y una con cambio pendiente), abrir la pantalla, filtrar y comprobar el contador.

**Acceptance Scenarios**:

1. **Given** la pantalla abierta, **When** cargan los datos, **Then** ve un estado de carga y luego la tabla con las columnas ACCIÓN, SEVERIDAD, COLOR, DETIENE, ACTIVA y ACCIONES, ordenada por severidad.
2. **Given** el contador sobre la tabla, **When** hay una acción, **Then** dice «1 registro vigente»; con cero o con más de una, «N registros vigentes».
3. **Given** una acción inactiva, **When** la ve en la tabla, **Then** aparece atenuada, con «No» en ACTIVA y solo con la acción «Editar».
4. **Given** una acción con una solicitud pendiente, **When** la ve, **Then** muestra la marca «Cambio pendiente · N» y no ofrece pedir otro cambio sobre ella.
5. **Given** el filtro de texto y el de estado, **When** escribe «ECA» o elige «Inactiva», **Then** la tabla muestra solo las que coinciden y el contador lo refleja.
6. **Given** que el servicio falla, **When** carga, **Then** ve un aviso de error con la opción de reintentar, no una pantalla rota.

---

### User Story 2 - Pedir el alta o el cambio de una acción (Priority: P1)

Una persona con la capacidad *Solicitar* pulsa «+ Acción» o «Editar» y completa el panel lateral: código, nombre, severidad, color, «Detiene la evaluación»,
«Activa» y un comentario para el aprobador. Al enviar se crea una solicitud de cambio que no rige hasta que otra persona la apruebe.

**Why this priority**: es el propósito de la pantalla; sin esto las acciones no se pueden mantener.

**Independent Test**: con el servicio simulado, crear una acción nueva, editar una existente y comprobar que cada una genera una solicitud pendiente con la marca en la fila.

**Acceptance Scenarios**:

1. **Given** «+ Acción», **When** completa código `D`, nombre, una severidad libre y color, y envía, **Then** se crea una solicitud de alta y la pantalla confirma «Solicitud N creada · no rige hasta su aprobación».
2. **Given** «Editar» sobre una acción, **When** abre el panel, **Then** ve el aviso «no rige hasta que otro aprobador lo apruebe», el código bloqueado y los demás campos con los valores vigentes.
3. **Given** un código repetido, vacío o con caracteres no permitidos, **When** intenta enviar, **Then** el campo muestra el error y no se crea nada.
4. **Given** una severidad que ya tiene otra acción, **When** intenta enviar, **Then** el campo muestra «La severidad N ya está asignada a X»; y si el servicio la rechaza con `BA-CRE-1220`, se muestra el mismo error en el campo.
5. **Given** que escribe un comentario, **When** envía, **Then** el comentario viaja con la solicitud.
6. **Given** una acción con una solicitud pendiente (el servicio responde `BA-CRE-3512`), **When** intenta pedir otro cambio, **Then** ve un aviso que indica la solicitud existente y no se crea otra.
7. **Given** una acción inactiva, **When** marca «Activa» desde «Editar» y envía, **Then** se crea la solicitud de reactivación.
8. **Given** una persona sin la capacidad *Solicitar*, **When** abre la pantalla, **Then** ve la tabla pero «+ Acción» y «Editar» están deshabilitados.

---

### User Story 3 - Ver dónde se usa una acción y pedir desactivarla (Priority: P2)

Al pulsar «Desactivar», la pantalla consulta en qué políticas se usa la acción (versiones en borrador o publicadas). Si está en uso, no deja pedir el cambio y le
muestra la lista para que corrija primero esas políticas; si no, le pide confirmar.

**Why this priority**: protege las políticas vigentes (FR-022 del backend) y explica el motivo del rechazo, pero la pantalla funciona sin ello.

**Independent Test**: con el servicio simulado, desactivar una acción libre (se crea la solicitud) y una en uso (aparece el aviso con la lista y no se crea nada).

**Acceptance Scenarios**:

1. **Given** una acción activa sin uso, **When** pulsa «Desactivar» y confirma, **Then** se crea una solicitud de desactivación.
2. **Given** una acción en uso, **When** pulsa «Desactivar», **Then** ve «No se puede desactivar X» con la lista (política, resultado Cumple / No cumple / Dato faltante, canal, producto y versión) y un botón «Entendido»; no queda solicitud creada.
   2b. **Given** que el servicio responde `BA-CRE-4302` al enviar (el uso cambió entre la consulta y el envío), **When** ocurre, **Then** ve el mismo aviso con la lista del error.
3. **Given** una acción en uso, **When** desde «Editar» quita la casilla «Activa» y envía, **Then** ve el mismo aviso.
4. **Given** la lista de políticas, **When** son muchas, **Then** el aviso se desplaza dentro de su cuadro sin salirse de la pantalla y se traen todas las páginas.
5. **Given** que la consulta de uso falla (por ejemplo 403 o error de red), **When** pulsa «Desactivar», **Then** ve un aviso de error y no se crea ninguna solicitud.

---

### Edge Cases

- **Tabla vacía**: sin acciones, la pantalla muestra «Aún no hay acciones» y el contador «0 registros vigentes»; «+ Acción» sigue disponible.
- **Dato desactualizado** (`BA-CRE-3511`): el aviso de conflicto de siempre; la pantalla recarga la lista.
- **Muchas acciones** (más de una página del servicio): se traen todas las páginas, igual que en canales y productos.
- **Sin permiso de lectura** (403) o sesión vencida (401): los avisos generales del portal, no uno propio de la pantalla.
- **Color desconocido** que devuelva el servicio: se muestra tal cual, en gris, sin romper la tabla.
- **Color y «Detiene»**: nunca se distinguen solo por color; cada color lleva su nombre escrito (accesibilidad).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La pantalla MUST leer las acciones de `GET /actions` (todas las páginas) y MUST NOT depender del listado de Maestros (`/masters`), que el servicio no tiene.
- **FR-002**: La tabla MUST mostrar ACCIÓN (código y nombre), SEVERIDAD, COLOR (con su nombre), DETIENE y ACTIVA, ordenada por severidad, con filtro de texto y de estado (todas / activas / inactivas).
- **FR-003**: El contador MUST decir «1 registro vigente» con uno y «N registros vigentes» con cero o más de uno; con paginación, «Mostrando a–b de n».
- **FR-004**: MUST mostrar estados de carga, de error con reintento y de tabla vacía, y avisarlos a las tecnologías de apoyo.
- **FR-005**: Alta y edición MUST validar antes de enviar, con las reglas del servicio: código de 1 a 5 caracteres (`A–Z`, `0–9`) y no repetido; nombre obligatorio de hasta 100 caracteres; severidad entera de 1 a 32 767 y no usada por otra acción; color entre verde, amarillo, rojo y gris (enviado como `VERDE`, `AMARILLO`, `ROJO`, `GRIS`). Los errores del servicio (`BA-CRE-1220`, código repetido, formato) MUST mostrarse en el campo correspondiente.
- **FR-006**: Cada alta, cambio, activación o desactivación MUST crearse como solicitud de cambio estructurada (`ACTION`, clave = código, operación `CREATE`, `UPDATE` o `DISABLE`, valor `{ name, severity, color, stopsEvaluation, active }`) y MUST NOT regir hasta su aprobación; la pantalla lo avisa.
- **FR-007**: «+ Acción» y «Editar» MUST abrir el **panel lateral** de la spec 003 con el aviso «no rige hasta que otro aprobador lo apruebe», código (bloqueado al editar), nombre, severidad, color, «Detiene la evaluación», «Activa» y «Comentario para el aprobador» (hasta 500 caracteres, enviado como `comment`), y el botón «Crear solicitud de cambio». Una acción inactiva se reactiva desde «Editar».
- **FR-008**: «Desactivar» MUST consultar `GET /actions/{code}/usage` (todas las páginas) antes de pedir el cambio: con uso, MUST mostrar «No se puede desactivar X» con la lista (política, resultado, canal, producto y versión) sin crear la solicitud; sin uso, MUST pedir confirmación y crear la solicitud. Lo mismo MUST ocurrir al quitar «Activa» desde «Editar». Si el servicio igual rechaza con `BA-CRE-4302`, MUST mostrar el mismo aviso con la lista del detalle `policies`. Si la consulta falla, MUST avisarlo y no crear nada.
- **FR-009**: Una acción con solicitud pendiente MUST mostrar la marca «Cambio pendiente · N» (componente de la spec 003) y MUST NOT ofrecer pedir otro cambio; si el servicio responde `BA-CRE-3512`, MUST avisar de la solicitud existente.
- **FR-010**: Sin la capacidad *Solicitar*, «+ Acción», «Editar» y «Desactivar» MUST aparecer deshabilitados; la lectura no depende de ella.
- **FR-011**: La pantalla MUST NOT ofrecer eliminar acciones en esta spec (el prototipo no lo muestra).
- **FR-012**: Hoy la tabla no muestra fechas; si se agrega alguna (por ejemplo la auditoría de una fila), MUST salir del formato configurable de la spec 003 (`dd/MM/yyyy`), no escrita a mano.
- **FR-013**: Los componentes nuevos MUST seguir la constitución: cuatro archivos por componente (clase, plantilla, estilos, prueba), línea `Origen:` en cada `.ts` y textos de interfaz en español desde el diccionario.
- **FR-014**: Tras crear una solicitud, la pantalla MUST refrescar las solicitudes pendientes para que la marca aparezca sin recargar.

### Key Entities

- **Acción**: `code` (1 a 5 caracteres `A–Z`/`0–9`), `name` (≤ 100), `severity` (entero único, 1–32 767), `color` (verde, amarillo, rojo, gris), `stopsEvaluation` (detiene la evaluación), `active`, `rowVersion` y auditoría.
- **Solicitud de cambio de acción**: tipo `ACTION`, clave = código, operación, valor propuesto, comentario del solicitante y estado (pendiente al crearse).
- **Uso de una acción**: lista de políticas que la usan, cada una con su código, la salida donde se usa (cumple, no cumple, dato faltante), canal, producto y versión del flujo (en borrador o publicada).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una persona pide una acción nueva (con comentario) en menos de 1 minuto desde que abre la pantalla.
- **SC-002**: El 100 % de las altas y cambios crean una solicitud pendiente visible en la fila sin recargar la página.
- **SC-003**: El 100 % de los intentos de desactivar una acción en uso muestran la lista de políticas, **antes** de pedir el cambio, y no dejan ninguna solicitud creada.
- **SC-004**: Ninguna acción con solicitud pendiente admite una segunda solicitud desde la pantalla.
- **SC-005**: La pantalla carga contra el backend de dev sin el aviso «No fue posible cargar los maestros».
- **SC-006**: La lista de uso de una acción aparece en menos de 1 segundo tras pulsar «Desactivar» (con el servicio en dev).

## Assumptions

- Los valores del servicio mandan sobre el prototipo (G2, G3, G4, G6); el prototipo conserva el diseño visual.
- El prototipo no ofrece «Activar» para una acción inactiva; la reactivación es por «Editar» con la casilla «Activa». Si se quisiera un botón propio, es un cambio posterior de la spec.
- «Dónde se usa» sale de `GET /actions/{code}/usage` (spec 014 del backend, contrato 1.7.0): es una foto del momento, por eso `BA-CRE-4302` se sigue atendiendo al enviar.
- Eliminar acciones queda fuera (FR-011); aprobar, rechazar y cancelar solicitudes quedan para la spec de «Solicitudes de cambio».
- Las secciones de Parámetros, Catálogos y Roles siguen con su implementación actual hasta sus propias specs; solo cambia la de Acciones.
- La severidad de otra acción puede cambiar entre que se abre el panel y se envía: el servicio es la fuente de verdad y `BA-CRE-1220` siempre se muestra.
