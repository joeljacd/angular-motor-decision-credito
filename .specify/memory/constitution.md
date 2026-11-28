# Constitución — Portal de administración del Motor de Decisión de Crédito (frontend)

**Versión**: 1.0.0 · **Ratificada**: 2026-11-28 · **Alcance**: este repositorio (`angular-motor-decision-credito`, Angular 22).
Hermana de la constitución del backend (`ba-motor-credito-backend`): el contrato público (`docs/contratos/openapi.yaml` del backend) manda sobre lo que el portal puede pedir y mostrar.
Las reglas con **MUST** no se negocian; para excepcionarlas hace falta aprobación del arquitecto y quedar escrito en `Complexity Tracking` del plan.

## P-I · Spec primero y trazabilidad

- Todo cambio de comportamiento nace de una spec en `specs/NNN-nombre/` (`spec.md`, `plan.md`, `tasks.md`) generada con el flujo de spec-kit y validada con `scripts/sdd/validar-spec`.
- Cada archivo `.ts` (y `.mjs` de `tools/`) creado o modificado lleva, después de los `import`, una línea por spec que lo tocó:
  `// Origen: specs/NNN-nombre/spec.md (FR-001, FR-002) · tasks.md (T001, T002)`. Si ya hay líneas `Origen:`, se agrega la nueva; no se borran. Los commits llevan los trailers `Spec: NNN-nombre` y `Task: TNNN`.
- No se implementa nada que no esté en `tasks.md`.

## P-II · Un componente, cuatro archivos

- Cada componente va en **cuatro archivos con el mismo nombre**: `nombre.ts` (clase), `nombre.html` (plantilla), `nombre.scss` (estilos) y `nombre.spec.ts` (pruebas). Sin plantilla ni estilos en línea (`templateUrl` y `styleUrl`).
- Los estilos son `.scss`. Se usan los tokens de tema (`--color-*`, `--font-*`); sin colores ni tamaños sueltos que ya existan como token.
- `npm run lint:structure` (`tools/check-component-files.mjs`) hace cumplir la regla en las carpetas migradas; una carpeta nueva se agrega a esa lista al migrarla y no se quita.

## P-III · Capas y alias

- `core/` (singletons: auth, api, state, http, theme, i18n, config, storage, util), `shared/ui/` (kit `ui-*`), `layout/`, `features/<pantalla>/`. Alias `@core @shared @layout @features @env`.
- Una pantalla no importa de otra pantalla; lo compartido sube a `core/` o `shared/`. `core/` no importa de `features/` ni de `layout/`. Sin carpetas `utils/` genéricas.
- La navegación y los permisos se mantienen en sincronía (`nav.config.ts` ↔ `app.routes.ts`).

## P-IV · Angular moderno

- Componentes **standalone**, `ChangeDetectionStrategy.OnPush`, **zoneless**, **signals** para el estado, `input()`/`output()`, control de flujo `@if/@for/@switch` con `track`. Formularios reactivos tipados.
- Nada de `any` sin justificar, `NgModule` nuevos, `ngClass`/`ngStyle` si basta `class`/`style`, ni suscripciones sin cierre (`takeUntilDestroyed`, `async` o `toSignal`).

## P-V · Contratos y datos

- Los componentes **no** llaman HTTP: usan servicios de `core/state` que usan clases abstractas de `core/api/*.api.ts` (contrato) con implementación `mock/` y `http/`. `provideApis()` elige según `environment.useMocks`.
- Las rutas y cuerpos HTTP salen del contrato del backend; lo que el backend aún no ofrece se marca como **contrato propuesto** en la spec y en `docs/`.
- Estados y enums viajan como **códigos** y se traducen en el portal. Los errores del backend llegan por código (`BA-…`) y se traducen.

## P-VI · Seguridad

- Tokens y sesión solo en `sessionStorage`; nunca en `localStorage`, URL ni logs. Las contraseñas no se guardan ni se registran.
- `returnUrl` acepta solo rutas internas. Menú, rutas y botones dependen de las capacidades que entrega el backend; el portal no inventa permisos y el backend sigue siendo quien decide.
- Sin datos personales en consola ni en mensajes de error. La compilación de producción no incluye mocks ni usuarios de demostración.

## P-VII · Textos, idioma y accesibilidad

- Todo texto visible sale del servicio de textos (`core/i18n`), en español; sin cadenas sueltas en plantillas nuevas.
- Controles con etiqueta, foco visible, contraste suficiente, `aria-live` para avisos y estados de carga, y navegación por teclado.

## P-VIII · Pruebas

- Todo componente, servicio, store, guard e interceptor tiene su `.spec.ts` (Vitest + jsdom): creación, cada rama de la plantilla (carga, vacío, error, éxito) y cada interacción.
- Cobertura de líneas ≥ 80 % en la carpeta tocada. Un error corregido lleva la prueba que lo habría detectado. Sin pruebas que dependan de la hora real o del orden de ejecución.

## P-IX · Idioma del código y estilo

- Código en **inglés** (tipos, variables, rutas, claves, estados); comentarios, documentación, commits y textos de pantalla en **español**.
- `prettier` (`npm run format`) y `.editorconfig` del repositorio. Sin dependencias nuevas sin aprobación (se declaran en `package.json` y las revisa el arquitecto).

## P-X · Calidad y entrega

- Antes de dar una tarea por terminada: `npm run lint:structure`, `npm run test:ci` y `npm run build` sin errores; la tarea se marca en `tasks.md`.
- Antes del merge request: `scripts/sdd/validar-spec` (con `--codigo`) sin FAIL. El MR va hacia `main`, con el pipeline en verde y la revisión de otra persona.
- No se cambian sin preguntar: esta constitución, el contrato del backend, los alias, la regla de estructura ni las versiones mayores de Angular.

## Gobierno

La constitución prevalece sobre las demás prácticas. Se enmienda con `/speckit-constitution`, aprobación del arquitecto y una línea en el historial de cambios al pie.

## Historial de cambios

- 1.0.0 · 2026-11-28 · Versión inicial para el frontend, derivada de las convenciones del repositorio (`README.md`, `docs/MIGRATION.md`) y de la constitución del backend.
