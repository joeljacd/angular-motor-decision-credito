# Tasks: Inicio de sesión y sesión del portal

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md)

Formato: `- [ ] Tnnn [P] [USn] Descripción con ruta`. `[P]` = se puede hacer en paralelo (archivos distintos). Ruta base `src/app/`.

## Fase A — Estructura de cuatro archivos y pruebas (sin cambiar el comportamiento)

- [x] T001 [US1] Separar `features/auth/login/login-page.ts` en `login-page.ts` + `login-page.html` (plantilla con `templateUrl`) y mantener `login-page.scss` (FR-014).
- [x] T002 [P] [US1] Separar `features/auth/login/boot-overlay.ts` en `.ts`, `.html` y `.scss` (FR-014).
- [x] T003 [US1] `features/auth/login/login-page.spec.ts`: crea; campos vacíos no llaman al servicio; envío válido navega al destino; 401 muestra «incorrectas» y limpia la contraseña; error de servicio muestra otro mensaje; segundo envío ignorado; `returnUrl` externo ignorado; texto del demo solo con mocks (FR-004, FR-010, SC-001).
- [x] T004 [P] [US1] `features/auth/login/boot-overlay.spec.ts`: crea y muestra el paso recibido.
- [x] T005 [P] [US3] `core/auth/auth.guards.spec.ts`: `authGuard` redirige con `returnUrl`, `guestGuard` manda al inicio con sesión, `permissionGuard` manda a `/403` (FR-006, FR-010).
- [x] T006 [P] [US2] Ampliar `core/auth/auth.service.spec.ts` (restore sin sesión, restore con token inválido, `firstAllowedScreen`, `logout`, `can`) para cubrir todas las ramas.
- [x] T007 [US1] Regla automática que falla si un componente de `features/auth` no tiene sus cuatro archivos (`tools/check-component-files.mjs` + `npm run lint:structure`), lista las excepciones y se ejecuta en `test:ci` (SC-004 de la spec 002 la reutiliza).
- [x] T008 Textos del login por `i18n` (revisar que no queden cadenas sueltas en `login-page.html`) y cobertura ≥ 80 % de `features/auth` y `core/auth` (SC-004).

**Punto de control A**: `npm run test:ci` y `npm run build` en verde; el login se ve y se comporta igual.

## Fase B — Comportamiento real contra el servicio de identidad

- [x] T023 [US1] Configuración por entorno: en `src/environments/environment.model.ts` reemplazar `apiBaseUrl` por `authBaseUrl` y `adminApiBaseUrl`; `environment.development.ts` **y** `environment.ts` (producción) con las mismas bases relativas `'/auth'` y `'/credits/decision-engine-admin/api/v1/admin'` (en los ambientes publicados el portal se sirve detrás del gateway; si un ambiente necesita otra base, se cambia solo ese archivo); actualizar `core/http/http.interceptors.ts` (Bearer solo hacia `adminApiBaseUrl`, nunca hacia `authBaseUrl`) y los `Http*Api` que usan `apiBaseUrl` (FR-015).
- [x] T024 [US1] `proxy.conf.json` en la raíz (`/auth` y `/credits` → `http://172.18.14.45:5080`, `changeOrigin: true`) y `"proxyConfig"` en el `serve` de desarrollo de `angular.json`; documentarlo en `quickstart.md` (FR-016).
- [x] T011 [US1] `core/api/http/http-auth.api.ts`: `login` con `POST {authBaseUrl}/token` (form-urlencoded, `grant_type=password`, `client_id=credits-decision-engine-frontend`); `400 invalid_grant` → credenciales incorrectas; `401 invalid_client`, `5xx` o red → error de servicio (FR-001, FR-003).
- [x] T012 [US3] Confirmar la ruta de **revocación del refresh token**: `POST {authBaseUrl}/revoke` (RFC 7009), publicada en `/auth/.well-known/openid-configuration` (verificado en dev el 2026-11-29).
- [x] T013 [US1] `Session` con `accessToken`, `refreshToken`, `expiresAt` y `userId` en `core/auth/auth.models.ts`; `core/auth/auth.service.ts` la guarda solo en `sessionStorage` (vía `core/storage/storage.service.ts`); contraseña y tokens fuera de logs; pruebas en `core/auth/auth.service.spec.ts` (nada en `localStorage`) (FR-001, FR-002, SC-005).
- [x] T014 [US2] `me()` con `GET {adminApiBaseUrl}/me` (envoltura `{ success, data, error, meta }`); mapear `user`, `displayName`, `roles`, `canRequest`, `canApprove`, `canAudit`, `canAdminSecurity`, `profile` y `options` a la sesión; `403 BA-SEC-NO-ACCESS`, otro `403` o `404` → descartar sesión y volver al login con «sin acceso» (FR-005, FR-006).
- [x] T022 [US2] Ingreso sin pre-alta: en `core/auth/auth.service.ts` y `features/auth/login/login-page.ts`/`.html`, un `403` de `/admin/me` con código `BA-SEC-NOT-ENROLLED` descarta la sesión y muestra la clave i18n `login.notEnrolled` («Tu usuario no está habilitado en el portal. Comunícate con el administrador.») en `core/i18n/es.ts` y `en.ts`; `MockAuthApi` lo responde para un usuario sin registro; pruebas en `login-page.spec.ts` y `auth.service.spec.ts` que lo distinguen de «sin acceso» (FR-003, FR-005; viene de la spec 002 FR-014).
- [x] T015 [US2] `rolesSealValid`/`rolesSealState` no se mapean (obsoletos desde el contrato 1.5.0): `core/api/http/http-auth.api.ts` los descarta al leer `/admin/me` y `MeInfo` (`core/auth/auth.models.ts`) no los tiene, así que no hay aviso ni se deshabilita aprobar por ellos; prueba en `core/api/http/http-auth.api.spec.ts` con `rolesSealValid: false` que no cambia las capacidades (FR-007).
- [x] T016 [US3] Interceptor: Bearer, `401` → renovación **única** compartida (`POST {authBaseUrl}/token` con `grant_type=refresh_token`) → reintento → cierre de sesión si falla (FR-008, SC-002); prueba con N llamadas simultáneas. `MockAuthApi` (`core/api/mock/mock-apis.ts`) implementa `refresh` para que el modo con mocks siga funcionando.
- [x] T017 [US3] Renovación preventiva antes del vencimiento en `core/auth/auth.service.ts` (un minuto antes de `expiresAt`), con un reloj inyectable (`core/auth/clock.ts`, token `CLOCK`) para las pruebas en `core/auth/auth.service.spec.ts` (FR-008).
- [x] T018 [US3] `logout()` revoca el refresh token con `POST {authBaseUrl}/revoke` (`token`, `token_type_hint=refresh_token`, `client_id`; si falla, igual cierra) y limpia la sesión; cierre cruzado entre pestañas (FR-009). `MockAuthApi` implementa `revoke` (no hace nada y responde bien).
- [x] T019 [US3] `restore()` valida con `/admin/me` y renueva si el token venció (FR-011).
- [x] T020 Mocks fuera de la compilación de producción (FR-012): el registro de los simuladores pasa de `core/api/api.providers.ts` a `core/api/mock/mock.providers.ts` (`provideMockApis()`), con un `core/api/mock/mock.providers.prod.ts` que devuelve `[]` y que la configuración `production` de `angular.json` usa por `fileReplacements` (el entorno de producción es `src/environments/environment.ts`; no existe `environment.prod`). Verificar con `npm run build` que el paquete de `dist/` no contiene los usuarios de ejemplo (`mfcevallos`, `lmora`) ni el aviso del modo demostración.
- [x] T021 Pruebas de extremo a extremo con `HttpTestingController` en `core/auth/auth.e2e.spec.ts`: los cuatro perfiles de ejemplo (solicitante, aprobador, auditor, sin roles) contra el menú (`layout/nav/nav.config.ts`) y las rutas permitidas, y SC-001…SC-005.

## Dependencias

- Fase A antes de la Fase B (salvo T006 y T008, que pueden cerrarse al final).
- **T023 → T024** y luego todo lo demás de la Fase B: sin bases ni proxy no hay llamadas reales.
- **T011 → T013 → T014**; T022 depende de T014 (rama de `403` de `/admin/me`).
- T016, T017 y T018 dependen de T011 y T013 (tokens en la sesión); T017 depende de T016.
- T019 depende de T014 y T016. T015 depende de T014. T020 es independiente. **T021 al final**.
- T040 de 002 (adaptador de seguridad contra el backend) depende de T023 (base `adminApiBaseUrl`).

**Punto de control B**: SC-001 a SC-005 con prueba automática; `npm run test:ci` y `npm run build` en verde.
