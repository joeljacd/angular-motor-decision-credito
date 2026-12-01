# Implementation Plan: Inicio de sesión y sesión del portal

**Branch**: `001-login` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Resumen

Dejar el login y la sesión como el servicio de identidad del banco los exige y con la estructura pedida por el equipo: cada componente en **cuatro archivos** (`.ts`, `.html`, `.scss`, `.spec.ts`).
Se hace en dos tiempos: **(A) estructura y pruebas** de lo que ya existe, sin cambiar el comportamiento visible; **(B) comportamiento real**: `HttpAuthApi` contra `/auth/token` y `/admin/me`, renovación con refresh token, cierre con revocación y «sin acceso» de vuelta al login.

## Contexto técnico

**Stack**: Angular 22 (standalone, signals, OnPush, zoneless), Vitest + jsdom (`ng test`), RxJS 7.8, CDK. Aliases `@core @shared @layout @features @env`. Estilos `.scss`.
**Contrato externo** ([contracts/auth.md](contracts/auth.md)): `POST {authBaseUrl}/token` (form-urlencoded: `grant_type=password`, `client_id=credits-decision-engine-frontend`, `username`, `password`; respuesta `access_token`, `expires_in` 900, `refresh_token`, `refresh_expires_in` 28800),
`POST {authBaseUrl}/token` con `grant_type=refresh_token` para renovar, `POST {authBaseUrl}/revoke` para revocar y `GET {adminApiBaseUrl}/me`. Bases: `authBaseUrl` = `{gateway}/auth`, `adminApiBaseUrl` = `{gateway}/credits/decision-engine-admin/api/v1/admin`.
**Desarrollo local**: proxy de `ng serve` (`proxy.conf.json`) hacia el gateway de dev, por el CORS del gateway (research R-07).
**Pruebas**: Vitest; cada componente con su `.spec.ts`; servicios con `HttpTestingController` o con el simulador (`provideTestApp`).
**Restricciones**: tokens solo en `sessionStorage`; nada de contraseñas en logs ni URL; `MockAuthApi` fuera de la compilación de producción.

## Estructura

```text
src/app/features/auth/login/
├── login-page.ts / .html / .scss / .spec.ts
└── boot-overlay.ts / .html / .scss / .spec.ts
src/app/core/auth/
├── auth.service.ts (+ .spec.ts)            # login, restore, logout, renovación única, sin acceso
├── auth.guards.ts  (+ .spec.ts)            # authGuard, guestGuard, permissionGuard
├── auth.interceptor (en core/http)         # Bearer y 401 → renovar una vez → reintentar → cerrar
src/app/core/api/
├── auth.api.ts                             # contrato (AuthApi)
├── http/http-auth.api.ts (+ .spec.ts)      # {authBaseUrl}/token, refresh, {authBaseUrl}/revoke, {adminApiBaseUrl}/me
├── mock/mock-apis.ts                       # MockAuthApi (solo desarrollo)
└── mock/mock.providers.ts (+ .prod.ts)     # registro de simuladores; vacío en producción (T020)
src/environments/
├── environment.model.ts                    # authBaseUrl, adminApiBaseUrl (reemplazan apiBaseUrl)
└── environment.ts / environment.development.ts
proxy.conf.json                             # /auth y /credits → gateway de dev (solo ng serve)
```

## Decisiones

- **Dos tiempos** para poder revisar la estructura sin mezclarla con el cambio de comportamiento: Fase A (T001–T008) estructura y pruebas; Fase B (T011–T024, empezando por T023 y T024) comportamiento real. El orden está en «Dependencias» de `tasks.md`.
- **Una sola renovación** a la vez con un `shareReplay` del intento en curso (SC-002).
- **Capacidades** = respuesta de `/admin/me` (no se reconstruyen en el portal); si es `403`/`404` se descarta la sesión y se vuelve al login con el mensaje (FR-005).
- **Mocks** se registran solo si `environment.useMocks`, y en la compilación de producción `fileReplacements` cambia `mock.providers.ts` por una versión vacía, de modo que `environment.ts` (producción) no arrastra `mock-*` (T020, verificable en `dist/`).
- **Textos** por claves en `core/i18n/es.ts`; códigos de error del backend traducidos por una tabla `errors.*`.

## Riesgos

- ~~La ruta de revocación del refresh token no está confirmada~~ → resuelta: `POST {gateway}/auth/revoke` (T012).
- Para entrar, el token de la persona debe traer en `roles` un rol de acceso del motor (`motor-decision.config.audit`, `.admin` o `.approver`); si el servicio de identidad no se lo asigna, `/admin/me` responde `403` y el portal muestra «sin acceso». Lo configura quien administra la identidad.
- `/admin/me` ya devuelve `options[]` y `canAdminSecurity` (spec 009 del backend): el menú se arma con ellos; los permisos simulados quedan solo para los mocks.

## Constitution Check

Contra `.specify/memory/constitution.md` v1.0.0.

| Principio | Estado | Cómo se cumple |
|---|---|---|
| P-I Spec y trazabilidad | ✅ Cumple | spec, plan y tareas en `specs/001-login`; líneas `Origen:` y trailers `Spec:`/`Task:` en cada cambio. |
| P-II Cuatro archivos | ✅ Cumple | T001–T002 separan `login-page` y `boot-overlay`; `lint:structure` (T007) lo verifica en `features/auth`. |
| P-III Capas y alias | ✅ Cumple | login en `features/auth`; sesión y guards en `core/auth`; HTTP en `core/api/http`. |
| P-IV Angular moderno | ✅ Cumple | standalone, OnPush, zoneless, signals; formulario reactivo tipado. |
| P-V Contratos y datos | ✅ Cumple | `AuthApi` abstracta con `MockAuthApi` y `HttpAuthApi`; contrato en `contracts/auth.md`; errores por código. |
| P-VI Seguridad | ✅ Cumple | tokens en `sessionStorage`, `returnUrl` interno, capacidades de `/admin/me`, sin mocks en producción (T020). |
| P-VII Textos y accesibilidad | ✅ Cumple | textos por `i18n` (T008); etiquetas, foco y `aria-live` en el login. |
| P-VIII Pruebas | ✅ Cumple | `.spec.ts` por componente, guards y servicio; cobertura ≥ 80 % (T008, T021). |
| P-IX Idioma y estilo | ✅ Cumple | código en inglés; comentarios y documentación en español; `.scss`. |
| P-X Calidad y entrega | ✅ Cumple | `lint:structure`, `test:ci` y `build` en cada punto de control; MR a `main`. |

**Revisión posterior al diseño**: sin cambios respecto de la evaluación inicial.

## Complexity Tracking

Sin incumplimientos que justificar.
