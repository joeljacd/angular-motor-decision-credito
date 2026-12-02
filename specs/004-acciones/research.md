# Research: Maestros — Acciones

Decisiones del plan 004. Cada una: decisión, razón y alternativas descartadas. Las referencias al código son del estado de `developer` (2026-12-02).

## R-1. Fuente de datos: `GET /actions`, no `GET /masters`

- **Decisión**: una `ActionsApi` propia (`actions()` y `usage(code)`) con adaptador HTTP y simulador, igual que `ChannelsProductsApi` de la 003.
- **Razón**: `GET /masters` no existe en el backend; por eso la pantalla en dev dice «No fue posible cargar los maestros». `MastersSnapshot.actions` y `actionUsage` no los usa nadie más que la sección de acciones y su simulador, así que se quitan del snapshot.
- **Descartado**: ampliar `MastersApi` (arrastra las otras secciones, que no están en esta spec).

## R-2. Todas las páginas

- **Decisión**: reutilizar `readAllPages` y `unwrap` de `core/api/http/envelope.ts` (`pageSize` = 200) para `/actions` y para `/actions/{code}/usage`.
- **Razón**: ya probado en la 003; el uso de una acción puede pasar de una página.

## R-3. Mapa del servicio al modelo del portal

- **Decisión**: `ActionMaster = { code, name, severity, color, stops, active, rowVersion, … }` con `color` en minúscula (`green`, `yellow`, `red`, `gray`) y `stops` a partir de `stopsEvaluation`. Un color desconocido se conserva y se pinta gris.
- **Razón**: el modelo de la sección ya usa `green/yellow/red/gray` y `stops`; el adaptador traduce en un solo lugar. Al enviar se traduce de vuelta (`green` → `VERDE`).
- **Descartado**: usar `VERDE…` en toda la interfaz (cambia estilos y pruebas existentes sin beneficio).

## R-4. Solicitudes: reutilizar la estructura de la 003

- **Decisión**: `ActionsRequests` (en `core/state`) arma `EntityChange { type: 'ACTION', key: code, operation, value, comment }`. Alta → `CREATE`; cambio → `UPDATE` con `{ name, severity, color, stopsEvaluation, active }`; activar o desactivar desde el botón → `DISABLE`; reactivar desde «Editar» (casilla «Activa») → `UPDATE` con `active: true`. `EntityChange.value` amplía su tipo con esos campos.
- **Razón**: el manejador del servicio lee el valor propuesto completo en `CREATE`/`UPDATE` y toma `active` de él; `ENABLE`/`DISABLE` no llevan valor. El botón «Desactivar» usa `DISABLE` (sin valor), y «Editar» con la casilla quitada usa `UPDATE` con `active: false`, porque el servicio exige el valor completo.
- **Comentario**: igual que la 003 (`features.requestComment`, ya activo); `comment` solo si tiene texto.

## R-5. «Desactivar»: consultar el uso antes

- **Decisión**: al pulsar «Desactivar» (y al enviar «Editar» con la casilla «Activa» quitada) se llama `usage(code)`: con elementos → `action-usage-dialog` en modo aviso con la lista, sin crear nada; sin elementos → el mismo diálogo en modo confirmación y luego la solicitud. Si la consulta falla (403, red) → aviso de error y no se crea nada.
- **Razón**: es lo que hace el prototipo y ahora el servicio lo permite (spec 014 del backend). La consulta es una foto: `BA-CRE-4302` se vuelve a evaluar al solicitar y al aprobar, así que el rechazo con `4302` sigue mostrando el mismo aviso (R-6).
- **Descartado**: pedir la desactivación y esperar el rechazo (peor experiencia, crea ruido en el servicio).

## R-6. Errores del servicio

- **Decisión**: `ApiErrorInfo` suma `policies: string[]`, leído del detalle con `field = "policies"` (el servicio manda ahí los códigos separados por coma, en `details[].code`). Claves: `BA-CRE-1220` → error en el campo severidad; `BA-CRE-1211` (código repetido) → error en el campo código; `BA-CRE-4302` → aviso de uso con `policies`; `BA-CRE-3512` y `3511` como en la 003.
- **Razón**: el formulario ya sabe pintar errores por campo (`fields`); solo falta mapear los códigos nuevos.

## R-7. Estructura y reutilización de componentes (P-II, P-III)

- **Decisión**: carpeta `features/masters/actions/` con 4 componentes: `actions-section`, `action-table`, `action-form-dialog`, `action-usage-dialog`; la carpeta entra a `STRUCTURE_DIRS`. Reutiliza `ui-pending-mark`, `ModalService` con `side: 'right'`, `ui-modal-frame [sheet]` y el filtro compacto de la 003.
- **Razón**: la tabla de acciones tiene otras columnas (severidad, color, detiene), por eso no cabe en `master-code-table`; y P-III prohíbe importar de otra pantalla, así que el formulario y el aviso de uso son propios (copian el patrón, no el archivo).

## R-8. Validación del formulario

- **Decisión**: código `^[A-Z0-9]{1,5}$` y no repetido (lista cargada); nombre obligatorio y hasta 100; severidad entero 1–32 767 y no usada por otra acción (mensaje «La severidad N ya está asignada a X»); color de la lista; el servicio manda si discrepa.
- **Razón**: spec FR-005; las reglas salen del manejador del backend (`ActionChangeHandler`), no del prototipo (G2, G3, G6).

## R-9. Orden y filtros

- **Decisión**: la tabla se ordena por severidad ascendente (como el prototipo); filtro de texto (código o nombre) y de estado (todas, activas, inactivas); contador singular/plural de la 003; columnas ordenables como las del prototipo no se piden en esta spec.
- **Razón**: el filtro compacto y el contador ya existen; ordenar por columna no está en la spec.
