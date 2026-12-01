# Implementation Plan: Maestros — Canales y productos

**Branch**: `003-canales-productos` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-canales-productos/spec.md`

## Summary

La pantalla «Maestros → Canales y productos» (pestañas Canales, Productos y Canal–producto) pasa de datos simulados al backend real
(`admin.openapi.yaml` 1.5.0): lee `/channels`, `/products` y `/channel-products`, y crea **solicitudes de cambio** (`POST /change-requests`) para altas,
cambios de nombre, habilitar y deshabilitar; las pendientes se reconocen por tipo y clave y se muestran con una marca sin enlace. Aprobar, rechazar y
cancelar quedan fuera (FR-015). El enfoque: una API por recurso (`ChannelsProductsApi`), un adaptador de solicitudes que lee la respuesta real y componentes
nuevos en cuatro archivos dentro de `features/masters/channels-products/`, sin tocar las otras secciones de Maestros (research R-1 a R-11). Además, el formato de fecha
dd/MM/yyyy pasa a ser un **parámetro de configuración** del portal leído por un servicio y un pipe (research R-12, FR-016), en lugar de repetirse a mano.

## Technical Context

**Language/Version**: TypeScript 6.0, Angular 22 (standalone, zoneless, signals, OnPush)

**Primary Dependencies**: las ya instaladas (`@angular/cdk`, RxJS); **ninguna nueva** (P-IX)

**Storage**: N/A en el portal; la sesión sigue en `sessionStorage` (spec 001)

**Testing**: Vitest + jsdom (`@angular/build:unit-test`); `provideTestApp()` fuerza simuladores; cobertura ≥ 80 % en `features/masters/channels-products`

**Target Platform**: navegadores de escritorio modernos; proxy de dev hacia el gateway (`proxy.conf.json`)

**Project Type**: aplicación web (SPA Angular), frontend del portal de administración del motor

**Performance Goals**: la pantalla muestra los tres listados en menos de 2 s con el servicio en dev; filtrar es instantáneo (en el navegador)

**Constraints**: el contrato del backend manda y no se cambia; sin eliminar canales ni productos; el comentario no existe al crear la solicitud; sin mocks en
producción; fechas en dd/MM/yyyy (con hora dd/MM/yyyy HH:mm) tomadas del parámetro de configuración, no escritas a mano

**Scale/Scope**: decenas de canales y productos; una pantalla con tres pestañas, 6 componentes nuevos (con la marca reutilizable y el pipe de fecha), 2 diálogos migrados a cuatro
archivos, 1 API nueva, el adaptador de solicitudes y el servicio de formato de fecha, que reemplaza los formatos de fecha escritos a mano en todo el portal

## Constitution Check

*GATE: debe pasar antes de la investigación; se vuelve a revisar tras el diseño.*

| Principio | Cumple | Cómo |
|---|---|---|
| **P-I** Spec primero y trazabilidad | ✅ | Spec 003 con `plan.md` y `tasks.md`; cada `.ts` tocado lleva su línea `// Origen:` y cada commit `Spec: 003-canales-productos` y `Task: TNNN` |
| **P-II** Un componente, cuatro archivos | ✅ | Los 5 componentes nuevos en `.ts/.html/.scss/.spec.ts`; los dos diálogos de `layout/dialogs` que esta spec toca (`user-info-dialog`, `theme-dialog`) se migran a cuatro archivos; las carpetas `features/masters/channels-products`, `shared/ui/data/pending-mark` y `layout/dialogs` entran a `STRUCTURE_DIRS` (research R-8) |
| **P-III** Capas y alias | ✅ | El servicio y el pipe de fecha en `core/config`; API y estado en `core/`; la pantalla en `features/masters/channels-products/`; la marca reutilizable en `shared/ui/`; sin importar de otra pantalla (la sección no usa `MasterSection` ni `MasterRequests`) |
| **P-IV** Angular moderno | ✅ | Standalone, OnPush, signals, `@if/@for` con `track`, formularios reactivos tipados, sin `any` |
| **P-V** Contratos y datos | ✅ | El formato de fecha es configuración por entorno (`Environment`), no cadena suelta; `ChannelsProductsApi` abstracta con `mock/` y `http/`; rutas y cuerpos del OpenAPI 1.5.0 ([contracts/](contracts/channels-products-api.md)); estados y operaciones como códigos, errores por `BA-…` |
| **P-VI** Seguridad | ✅ | Sin tokens fuera de `sessionStorage`; botones según `canRequest` y firma disponible; el backend decide; sin datos personales en consola; producción sin mocks |
| **P-VII** Textos, idioma y accesibilidad | ✅ | Textos en `core/i18n` (claves `cp.*`); pestañas, tabla y matriz por teclado; interruptores con etiqueta «canal / producto»; `aria-live` en carga y avisos |
| **P-VIII** Pruebas | ✅ | `.spec.ts` por componente, store, adaptador y API simulada; cada estado (carga, vacío, error, éxito) y cada interacción; ≥ 80 % en la carpeta |
| **P-IX** Idioma del código y estilo | ✅ | Código en inglés, comentarios y textos en español; sin dependencias nuevas |
| **P-X** Calidad y entrega | ✅ | `lint:structure`, `test:ci`, `build` y `validar-spec` (con `--codigo`) antes del MR; el MR va a `main` desde la rama de la spec |

Sin incumplimientos: no se llena *Complexity Tracking*. **Re-evaluación tras el diseño**: se mantiene (el diseño no agrega dependencias, capas ni excepciones).

Nota para el arquitecto: la constitución (P-X) y `AGENTS.md` hablan de merge request «hacia `main`»; desde el 2026-12-01 el equipo desarrolla desde
`developer`. No se cambia la constitución aquí; queda como asunto para `/speckit-constitution`.

## Project Structure

### Documentation (this feature)

```text
specs/003-canales-productos/
├── spec.md
├── plan.md                      # este archivo
├── research.md                  # decisiones R-1 a R-11
├── data-model.md                # MasterCode, ChannelProduct, ChangeRequest ampliado, estados de la matriz
├── quickstart.md                # validación con simuladores y contra dev
├── contracts/
│   └── channels-products-api.md # rutas, cuerpos y errores (OpenAPI 1.5.0)
├── checklists/requirements.md
└── tasks.md                     # lo genera /speckit-tasks
```

### Source Code (repository root)

```text
src/app/
├── core/
│   ├── api/
│   │   ├── channels-products.api.ts          # NUEVO: MasterCode, ChannelProduct, ChannelsProductsApi
│   │   ├── change-requests.api.ts            # amplía ChangeRequest (entityType/Key/operation) y NewChangeRequest.entity
│   │   ├── api-error.ts                      # claves de BA-CRE-3512 y 3511
│   │   ├── api.providers.ts                  # registra la API nueva (mock y http)
│   │   ├── http/
│   │   │   ├── envelope.ts                   # NUEVO: Envelope, unwrap y lectura de todas las páginas
│   │   │   ├── http-channels-products.ts     # NUEVO: adaptador de /channels, /products, /channel-products
│   │   │   ├── http-change-requests.ts       # NUEVO: list/create contra el servicio con su mapeo (sale de http-apis.ts)
│   │   │   ├── http-apis.ts                  # se quita HttpChangeRequestsApi
│   │   │   └── http-audit-security.ts        # usa el envelope compartido y DateFormatService (ISO → texto)
│   │   └── mock/
│   │       ├── mock-channels-products.ts     # NUEVO: simulador con los tres estados de combinación
│   │       ├── mock-masters.ts               # exporta CHANNELS, PRODUCTS y MATRIX
│   │       ├── mock-apis.ts                  # create conserva `entity`
│   │       └── mock.providers.ts             # registra el simulador
│   ├── config/
│   │   ├── date-format.service.ts            # NUEVO: DateFormatService (date, dateTime) con los parámetros de APP_CONFIG
│   │   └── app-date.pipe.ts                  # NUEVO: pipes appDate y appDateTime
│   ├── state/
│   │   ├── channels-products.store.ts        # NUEVO: listados, carga y error
│   │   └── change-requests.store.ts          # pendingOf(entityType, entityKey)
│   └── i18n/ (es.ts, en.ts)                  # claves cp.*
├── ../environments/ (model, environment, environment.development)   # dateFormat y dateTimeFormat
├── layout/dialogs/                           # user-info-dialog y theme-dialog migrados a cuatro archivos; el inicio de sesión usa DateFormatService
├── core/util/date.ts                         # se quitan formatDmy, formatDmyHm, parseDmy, dmyToIso y daysUntil (queda addDays)
├── core/http/http.interceptors.ts            # BA-CRE-3512 no abre el diálogo global de conflicto
├── shared/ui/data/pending-mark/              # NUEVO: ui-pending-mark (cuatro archivos)
└── features/masters/
    ├── masters-page.ts                       # solo cambia el import de la sección
    ├── channels-products-section.ts / .scss  # SE QUITAN (pasan a la carpeta nueva)
    └── channels-products/                    # NUEVO: cuatro archivos por componente
        ├── channels-products-section.*       # encabezado, pestañas y estados
        ├── master-code-table.*               # canales y productos: filtro, paginación, acciones, marca de pendiente
        ├── channel-product-matrix.*          # matriz con interruptores
        ├── master-code-form-dialog.*         # alta y edición (código, nombre)
        └── change-confirm-dialog.*           # confirmación de habilitar y deshabilitar
tools/check-component-files.mjs               # agrega las dos carpetas nuevas
docs/MIGRATION.md                             # estado de la conexión
```

**Structure Decision**: aplicación web de un solo proyecto (frontend). La sección se mueve a su subcarpeta para cumplir P-II sin migrar las otras cuatro
secciones de Maestros; los dos diálogos de `layout/dialogs` se migran porque la spec toca uno (research R-8). El estado vive en `core/state` y la pantalla solo lo lee (P-V).

## Complexity Tracking

Sin incumplimientos que justificar.
