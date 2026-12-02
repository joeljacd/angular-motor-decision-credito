# Migración pantalla por pantalla

Referencias del prototipo en `docs/prototype/` (marcado Angular-like con sintaxis propia: `{{ }}`, `x-if`, etc.).
`app-script.js` contiene la lógica/datos del prototipo; `screens/*.html` el markup de cada pantalla.

| Ruta | Permiso (`data.option`) | Componente actual | Referencia |
|---|---|---|---|
| `/inicio` | `inicio` | **hecho** `features/dashboard` | `inicio.html` |
| `/flows` | `flujos` | hecho | `flujos.html` |
| `/flows/editor` | `flujos` | hecho | `editor-borrador.html` |
| `/flows/review` | `flujos` | hecho | `revision.html` |
| `/requests` | `solicitudes` | hecho | `solicitudes.html` |
| `/masters/*` (5) | `m-channels`, `m-actions`, `m-parameters`, `m-catalogs`, `m-roles` | hecho (un componente, `data.section`) | `maestros.html` (+ `maestros-sin-identificar.html`: confirmar a qué sección pertenece) |
| `/history` | `historial` | hecho | `historial.html` |
| `/integrity` | `integridad` | hecho | `integridad.html` |
| `/users` | `users` (ver) · `cap.security.admin` (cambiar) | **spec 002**: pre-alta, edición con estado e historial; cuatro archivos por componente | `usuarios.html` |
| `/profiles` | `profiles` (ver) · `cap.security.admin` (cambiar) | **spec 002**: módulos, roles del motor, personas e historial; cuatro archivos por componente | `perfiles.html` |

## Receta para portar una pantalla
1. Crear `core/api/<x>.api.ts` (clase abstracta = token DI) + `mock/` + `http/` y registrarla en `api.providers.ts`.
2. Store con signals en `core/state/` (si el estado se comparte entre pantallas).
3. Reemplazar el placeholder en `features/<x>/` y reutilizar `shared/ui` (tablas: clases `.ui-table`; formularios: `ui-form-field` + `ui-input/select/...`; confirmaciones: `ModalService.confirm`).
4. Textos en `core/i18n/es.ts` (y `en.ts` si aplica). Nada de strings sueltos en plantillas.
5. Spec mínimo del store/servicio y del componente.


## Estado de las pantallas y decisiones

Todas las pantallas del prototipo están construidas con router (lazy), estados de carga/error y servicios mock (`environment.useMocks`, activo por defecto).

- **Contratos HTTP** (`core/api/http/*`): son una propuesta; confirmar rutas y payloads con backend antes de apagar los mocks.
- **Textos**: el código está en inglés y los textos de UI en español dentro de las plantillas (no pasan por i18n todavía).
- **Maestros**: nada se edita directo; cada cambio crea una solicitud (`MasterRequests`). Reglas: acción en uso no se desactiva, el último rol aprobador no se desactiva, parámetros con validación por código.
- **Editor de flujos** (`features/flows/editor/`): réplica de `editor-borrador.html` — árbol de estructura con arrastrar y soltar, paneles de categoría/política/lógica con formulario de condición en línea, panel de validación y pestañas de recursos (variables, campos del request, catálogos con carga masiva por CSV pegado). Diferencias: los recursos se editan en un panel bajo la tabla (no en hoja lateral) y la carga masiva es un solo paso (pegar CSV) en lugar del asistente de 3 pasos. La validación (`flow-validation.ts`) bloquea el envío a revisión.
- **Revisión**: control de cuatro ojos (quien editó no aprueba). Con mocks, el diálogo de aprobación permite simular conflicto (409) y error del motor.
- **Seguridad (spec 002)**: «Usuarios» solo crea (pre-alta con usuario de red y correo, sin directorio: queda pendiente y sin perfil; el nombre llega con el primer ingreso) y edita cargo y estado; «Perfiles» asigna módulos con opciones y acciones, roles del motor (solicitar, aprobar, auditar) y personas (un solo perfil por persona) en una sola operación. Cambios directos con historial (pestaña «Historial» en ambas). Reglas: nadie se inactiva ni se quita a sí mismo, siempre queda un administrador (`cap.security.admin`) y un perfil activo con «aprobar». Conectado al backend real (spec 009, `admin.openapi.yaml` 1.5.0) bajo `{adminApiBaseUrl}/security/*` con `useMocks: false`: envoltura del motor, fechas ISO, `pageSize` en el historial y el 409 de «ya tiene alta» sin diálogo de conflicto; `m-roles` ya no se asigna a perfiles. Contrato en `specs/002-modulo-seguridad/contracts/security-api.md`; textos por i18n.
- **Canales y productos (spec 003)**: lee del servicio real `/channels`, `/products` y `/channel-products` (todas las páginas) con `ChannelsProductsApi`; la pantalla (`features/masters/channels-products/`) tiene tres pestañas —Canales, Productos y Canal–producto— y **todo cambio es una solicitud** (`POST /change-requests` con `{ entityType, entityKey, operation, proposedValue }`, sin comentario) que aprueba otra persona; lo vigente no cambia hasta entonces. La tabla sigue al prototipo —código, nombre, habilitado y **versiones** (se calculan sumando `GET /flows/{canal}/{producto}` por combinación; «—» si no se pueden obtener)—, «Editar» y «+ Canal» se abren como **panel lateral** (`ModalService` con `side: 'right'`) con la casilla «Habilitado» (un `UPDATE` o `CREATE` con `{ name, active }`) y el «Comentario para el aprobador», que **viaja con `features.requestComment` (activo)**; el backend lo implementa en su spec `012-comentario-solicitud-cambio` (con el parámetro en `false` el portal no lo envía y avisa) y **«Solicitar eliminar» se muestra pero abre un aviso «en construcción»**: el servicio todavía no permite eliminar y no se crea ninguna solicitud. Un canal o producto solo se deshabilita. Lo pendiente se reconoce por tipo y clave (`CHANNEL` `1`, `CHANNEL_PRODUCT` `1/2`) y se muestra con la marca «Cambio pendiente» sin enlace. **Aprobar, rechazar y cancelar desde el portal quedan para la spec de «Solicitudes de cambio»**: hasta entonces esa pantalla y la bandeja «Puedo aprobar» ven solo las solicitudes **pendientes** con el servicio real (`ChangeRequestsStore.load` pide `status=PENDING`) y sus rutas de aprobar, rechazar y cancelar siguen sin mapear al servicio. Las otras tres secciones de Maestros (parámetros, catálogos y roles) siguen con simuladores.
- **Acciones (spec 004)**: lee del servicio real `GET /actions` (todas las páginas) con `ActionsApi` y consulta `GET /actions/{code}/usage` (contrato 1.7.0, spec 014 del backend) **antes** de pedir una desactivación; la pantalla (`features/masters/actions/`) reemplaza a la que leía `GET /masters` (que el servicio no tiene) y `MastersSnapshot` ya no trae acciones. **Todo cambio es una solicitud** (`POST /change-requests` con `entityType = ACTION`, clave = código y `CREATE` / `UPDATE` con `{ name, severity, color, stopsEvaluation, active }` o `DISABLE` sin valor; el color viaja como `VERDE` / `AMARILLO` / `ROJO` / `GRIS`). El código es de 1 a 5 caracteres (`A–Z`, `0–9`) y la severidad un entero de 1 a 32 767 única (`BA-CRE-1220`); `BA-CRE-1211` marca el código repetido. Una acción en uso no se desactiva: el portal muestra la lista de políticas (consulta de uso) y, si el servicio igual rechaza con `BA-CRE-4302`, el mismo aviso con el detalle `policies`. Una acción inactiva se reactiva desde «Editar» con la casilla «Activa» (`UPDATE`); no se ofrece eliminar. Usa el panel lateral, la marca «Cambio pendiente» y el comentario de la 003.
- **Formato de fecha (spec 003, FR-016)**: dd/MM/yyyy (con hora, dd/MM/yyyy HH:mm) es un parámetro de configuración (`dateFormat` y `dateTimeFormat` en `src/environments/`), no una cadena escrita en cada pantalla. `DateFormatService` (`core/config`) da formato y lee fechas de texto (`date`, `dateTime`, `parse`, `toIsoDay`, `daysUntil`) y los pipes `appDate` y `appDateTime` lo usan en las plantillas; los adaptadores y simuladores lo usan para convertir las fechas ISO del servicio. En `core/util/date.ts` solo queda `addDays`. Es distinto del parámetro `FORMATO_FECHA` de Maestros → Parámetros, que es del motor (fechas que acepta en las solicitudes de evaluación). Los textos de fecha **sembrados** en los datos de demostración de los simuladores (`mock-data`, `mock-history.data`) siguen en dd/MM/yyyy.
- Matriz canal–producto y `GRIS` de acciones usan los tokens de tema existentes.
- `maestros-sin-identificar.html` del prototipo se tomó como recursos del editor; confirmar.

## Convención de idioma

Todo el código va en inglés (rutas, identificadores, campos de modelos, claves y códigos de estado como `pending`, `active`, `sealed`, `green`); los comentarios van en español y los títulos y textos visibles de las pantallas también. Quedan en español solo los datos de dominio que el backend envía como etiquetas (tipo de elemento, acción y tipo de cambio de una solicitud, p. ej. «Canal», «Alta»), los códigos de parámetros del motor (`DIAS_VENCIMIENTO`…) y los datos de demostración.
