# Implementation Plan: Maestros — Acciones

**Branch**: `004-acciones` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-acciones/spec.md`

## Summary

La pantalla «Maestros → Acciones» pasa de datos simulados al backend real (`admin.openapi.yaml` 1.7.0): lee `GET /actions` (todas las páginas), consulta `GET /actions/{code}/usage`
antes de pedir una desactivación y crea **solicitudes de cambio** (`POST /change-requests`, `entityType = ACTION`) para altas, cambios, activar y desactivar. Las pendientes se
reconocen por tipo y clave y se muestran con la marca sin enlace de la spec 003. El enfoque: una API nueva (`ActionsApi` con `actions()` y `usage(code)`), un almacén, un servicio
de solicitudes que reutiliza `ChangeRequestsStore` y `EntityChange` de la 003, y componentes nuevos en cuatro archivos dentro de `features/masters/actions/` con el panel lateral
y el comentario de la 003. No se toca ninguna otra sección de Maestros (research R-1 a R-9).

## Technical Context

**Language/Version**: TypeScript 6.0, Angular 22 (standalone, zoneless, signals, OnPush)

**Primary Dependencies**: las ya instaladas (`@angular/cdk`, RxJS); **ninguna nueva** (P-IX)

**Storage**: N/A en el portal; la sesión sigue en `sessionStorage` (spec 001)

**Testing**: Vitest + jsdom (`@angular/build:unit-test`); `provideTestApp()` fuerza simuladores; cobertura ≥ 80 % en `features/masters/actions`

**Target Platform**: navegadores de escritorio modernos; proxy de dev hacia el gateway (`proxy.conf.json`)

**Project Type**: aplicación web (SPA Angular), frontend del portal de administración del motor

**Performance Goals**: la tabla aparece en menos de 2 s con el servicio en dev; filtrar es instantáneo (en el navegador); la lista de uso aparece en menos de 1 s tras pulsar «Desactivar»

**Constraints**: el contrato del backend manda y no se cambia; sin eliminar acciones (FR-011); `BA-CRE-4302` se sigue atendiendo al enviar; sin mocks en producción; fechas del
formato configurable de la 003; el comentario viaja con `features.requestComment`

**Scale/Scope**: decenas de acciones (tabla de una sola página en la práctica) y hasta cientos de políticas en el uso de una acción; una pantalla, 4 componentes nuevos, 1 API,
1 almacén, 1 servicio de solicitudes y un simulador

## Constitution Check

*GATE: debe pasar antes de la investigación; se vuelve a revisar tras el diseño.*

| Principio | Cumple | Cómo |
|---|---|---|
| **P-I** Spec primero y trazabilidad | ✅ | Spec 004 con `plan.md` y `tasks.md`; cada `.ts` tocado lleva su línea `// Origen:` y cada commit `Spec: 004-acciones` y `Task: TNNN` |
| **P-II** Un componente, cuatro archivos | ✅ | Los 4 componentes nuevos en `.ts/.html/.scss/.spec.ts`; la carpeta `features/masters/actions` entra a `STRUCTURE_DIRS` (research R-7) |
| **P-III** Capas y alias | ✅ | API y estado en `core/`; la pantalla en `features/masters/actions/`; reutiliza de `shared/ui` y `core` (marca de pendiente, panel lateral, tabla); no importa de `features/masters/channels-products` (la confirmación y el formulario son propios) |
| **P-IV** Angular moderno | ✅ | Standalone, OnPush, signals, `@if/@for` con `track`, formularios reactivos tipados, sin `any` |
| **P-V** Contratos y datos | ✅ | `ActionsApi` abstracta con `mock/` y `http/`; rutas y cuerpos del OpenAPI 1.7.0 ([contracts/](contracts/actions-api.md)); color, resultado y operación como códigos, errores por `BA-…` |
| **P-VI** Seguridad | ✅ | Sin tokens fuera de `sessionStorage`; botones según la capacidad *Solicitar*; el backend decide (la consulta de uso es una foto, `4302` se revalida); sin datos personales en consola; producción sin mocks |
| **P-VII** Textos, idioma y accesibilidad | ✅ | Textos en `core/i18n` (claves `act.*`); tabla y panel por teclado; el color nunca va solo (lleva su nombre); `aria-live` en carga y avisos |
| **P-VIII** Pruebas | ✅ | `.spec.ts` por componente, almacén, servicio, adaptador y simulador; cada estado (carga, vacío, error, éxito) y cada interacción; ≥ 80 % en la carpeta |
| **P-IX** Idioma del código y estilo | ✅ | Código en inglés, comentarios y textos en español; sin dependencias nuevas |
| **P-X** Calidad y entrega | ✅ | `lint:structure`, `test:ci`, `build` y `validar-spec` (con `--codigo`) antes del MR; el MR va de `developer` a `main` (ver nota de la 003) |

Sin incumplimientos: no se llena *Complexity Tracking*. **Re-evaluación tras el diseño**: se mantiene (sin dependencias, capas ni excepciones nuevas).

## Project Structure

### Documentation (this feature)

```text
specs/004-acciones/
├── spec.md
├── plan.md                  # este archivo
├── research.md              # decisiones R-1 a R-9
├── data-model.md            # ActionMaster, ActionUsage, ActionRequest, errores
├── quickstart.md            # validación con simuladores y contra dev
├── contracts/
│   └── actions-api.md       # rutas, cuerpos y errores (OpenAPI 1.7.0)
├── checklists/requirements.md
└── tasks.md                 # lo genera /speckit-tasks
```

### Source Code (repository root)

```text
src/app/
├── core/
│   ├── api/
│   │   ├── actions.api.ts                 # NUEVO: ActionMaster, ActionColor, ActionUsage, ActionsApi { actions(); usage(code) }
│   │   ├── masters.api.ts                 # se quitan `actions` y `actionUsage` de MastersSnapshot (ya no los usa nadie más)
│   │   ├── api-error.ts                   # ApiErrorInfo suma `policies` (detalle de BA-CRE-4302) y las claves de 1220/1211/4302
│   │   ├── api.providers.ts               # registra la API nueva (mock y http)
│   │   ├── http/
│   │   │   ├── http-actions.ts            # NUEVO: adaptador de /actions y /actions/{code}/usage (color VERDE→green, todas las páginas)
│   │   │   └── http-change-requests.ts    # el valor propuesto admite el de una acción (stopsEvaluation, severity, color)
│   │   └── mock/
│   │       ├── mock-actions.ts            # NUEVO: simulador (5 acciones, usos, 1220 y 4302)
│   │       ├── mock-masters.ts            # se quitan ACTIONS y actionUsage
│   │       └── mock.providers.ts          # registra el simulador
│   ├── state/
│   │   ├── actions.store.ts               # NUEVO: lista, carga, error y reintento
│   │   └── actions-requests.ts            # NUEVO: createAction, updateAction, setActionEnabled (reutiliza ChangeRequestsStore)
│   └── i18n/ (es.ts, en.ts)               # claves act.*
├── core/api/change-requests.api.ts        # EntityChange.value admite { severity, color, stopsEvaluation }
└── features/masters/
    ├── masters-page.ts                    # solo cambia el import de la sección
    ├── actions-section.ts                 # SE QUITA (pasa a la carpeta nueva)
    └── actions/                           # NUEVO: cuatro archivos por componente
        ├── actions-section.*              # encabezado, estados, «+ Acción» y flujo de desactivar
        ├── action-table.*                 # tabla: filtro, orden, color con nombre, pendiente y acciones
        ├── action-form-dialog.*           # panel lateral: alta y edición
        └── action-usage-dialog.*          # «No se puede desactivar X» con la lista, o la confirmación si no hay uso
tools/check-component-files.mjs            # agrega la carpeta nueva
docs/MIGRATION.md                          # estado de la conexión
```

**Structure Decision**: aplicación web de un solo proyecto (frontend). La sección se mueve a su subcarpeta para cumplir P-II sin migrar las otras secciones de Maestros. El
estado vive en `core/state` y la pantalla solo lo lee (P-V). Parámetros, Catálogos y Roles siguen con `MastersStore` hasta sus propias specs.

## Complexity Tracking

Sin incumplimientos que justificar.
