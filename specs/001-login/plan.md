# Implementation Plan: Inicio de sesión y sesión del portal

**Branch**: `feat/001-login-seguridad` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Resumen

Dejar el login y la sesión como el servicio de identidad del banco los exige y con la estructura pedida por el equipo: cada componente en **cuatro archivos** (`.ts`, `.html`, `.scss`, `.spec.ts`).
Se hace en dos tiempos: **(A) estructura y pruebas** de lo que ya existe, sin cambiar el comportamiento visible; **(B) comportamiento real**: `HttpAuthApi` contra `/auth/token` y `/admin/me`, renovación con refresh token, cierre con revocación y «sin acceso» de vuelta al login.

## Contexto técnico

**Stack**: Angular 22 (standalone, signals, OnPush, zoneless), Vitest + jsdom (`ng test`), RxJS 7.8, CDK. Aliases `@core @shared @layout @features @env`. Estilos `.scss`.
**Contrato externo**: `POST /auth/token` (form-urlencoded: `grant_type=password`, `client_id=credits-decision-engine-frontend`, `username`, `password`; respuesta `access_token`, `expires_in` 900, `refresh_token`, `refresh_expires_in` 28800) y
`POST /auth/token` con `grant_type=refresh_token` para renovar; revocación del refresh token según el servicio de identidad (**confirmar la ruta** con el equipo de Auth, T012); `GET /credits/decision-engine/api/v1/admin/me`.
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
├── http/http-auth.api.ts (+ .spec.ts)      # /auth/token, refresh, revocación, /admin/me
└── mock/mock-auth.api.ts                   # solo desarrollo
```

## Decisiones

- **Dos tiempos** para poder revisar la estructura sin mezclarla con el cambio de comportamiento (T001–T010 estructura; T011–T020 comportamiento).
- **Una sola renovación** a la vez con un `shareReplay` del intento en curso (SC-002).
- **Capacidades** = respuesta de `/admin/me` (no se reconstruyen en el portal); si es `403`/`404` se descarta la sesión y se vuelve al login con el mensaje (FR-005).
- **Mocks** se registran solo si `environment.useMocks`; el `environment.prod` no importa `mock-*` (SC verificable con el análisis del bundle).
- **Textos** por claves en `core/i18n/es.ts`; códigos de error del backend traducidos por una tabla `errors.*`.

## Riesgos

- La ruta de revocación del refresh token no está confirmada → T012 antes de T018.
- `/admin/me` devuelve solo capacidades; las opciones de menú por perfil vienen de la spec 002 (contrato propuesto): mientras tanto el menú se arma con la capacidad y los permisos simulados.
