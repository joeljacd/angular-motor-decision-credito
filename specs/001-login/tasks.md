# Tasks: Inicio de sesión y sesión del portal

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md)

Formato: `- [ ] Tnnn [P] [USn] Descripción con ruta`. `[P]` = se puede hacer en paralelo (archivos distintos). Ruta base `src/app/`.

## Fase A — Estructura de cuatro archivos y pruebas (sin cambiar el comportamiento)

- [x] T001 [US1] Separar `features/auth/login/login-page.ts` en `login-page.ts` + `login-page.html` (plantilla con `templateUrl`) y mantener `login-page.scss` (FR-014).
- [x] T002 [P] [US1] Separar `features/auth/login/boot-overlay.ts` en `.ts`, `.html` y `.scss` (FR-014).
- [x] T003 [US1] `features/auth/login/login-page.spec.ts`: crea; campos vacíos no llaman al servicio; envío válido navega al destino; 401 muestra «incorrectas» y limpia la contraseña; error de servicio muestra otro mensaje; segundo envío ignorado; `returnUrl` externo ignorado; texto del demo solo con mocks (FR-004, FR-010, SC-001).
- [x] T004 [P] [US1] `features/auth/login/boot-overlay.spec.ts`: crea y muestra el paso recibido.
- [x] T005 [P] [US3] `core/auth/auth.guards.spec.ts`: `authGuard` redirige con `returnUrl`, `guestGuard` manda al inicio con sesión, `permissionGuard` manda a `/403` (FR-006, FR-010).
- [ ] T006 [P] [US2] Ampliar `core/auth/auth.service.spec.ts` (restore sin sesión, restore con token inválido, `firstAllowedScreen`, `logout`, `can`) para cubrir todas las ramas.
- [x] T007 [US1] Regla automática que falla si un componente de `features/auth` no tiene sus cuatro archivos (`tools/check-component-files.mjs` + `npm run lint:structure`), lista las excepciones y se ejecuta en `test:ci` (SC-004 de la spec 002 la reutiliza).
- [ ] T008 Textos del login por `i18n` (revisar que no queden cadenas sueltas en `login-page.html`) y cobertura ≥ 80 % de `features/auth` y `core/auth` (SC-004).

**Punto de control A**: `npm run test:ci` y `npm run build` en verde; el login se ve y se comporta igual.

## Fase B — Comportamiento real contra el servicio de identidad

- [ ] T011 [US1] `core/api/http/http-auth.api.ts`: `login` con `POST /auth/token` (`grant_type=password`, cliente público), errores `400/401` → credenciales incorrectas, `5xx` o red → error de servicio (FR-001, FR-003).
- [ ] T012 [US3] Confirmar con el equipo de Auth la ruta de **revocación del refresh token** y registrarla en `plan.md` (riesgo abierto).
- [ ] T013 [US1] `Session` con `accessToken`, `refreshToken`, `expiresAt`; guardado solo en `sessionStorage`; contraseña y tokens fuera de logs (FR-001, FR-002, SC-005).
- [ ] T014 [US2] `me()` con `GET …/admin/me`; mapear `canRequest/canApprove/canAudit/roles/rolesSealValid` a la sesión; `403`/`404` → descartar sesión y volver al login con «sin acceso» (FR-005, FR-006).
- [ ] T015 [US2] Aviso con `rolesSealValid=false` y aprobar deshabilitado (FR-007).
- [ ] T016 [US3] Interceptor: Bearer, `401` → renovación **única** compartida → reintento → cierre de sesión si falla (FR-008, SC-002); prueba con N llamadas simultáneas.
- [ ] T017 [US3] Renovación preventiva antes del vencimiento (con `clock` inyectable para las pruebas).
- [ ] T018 [US3] `logout()` revoca el refresh token (si falla, igual cierra) y limpia la sesión; cierre cruzado entre pestañas (FR-009).
- [ ] T019 [US3] `restore()` valida con `/admin/me` y renueva si el token venció (FR-011).
- [ ] T020 `environment.prod` sin `MockAuthApi` ni usuarios demo (FR-012); verificar el bundle de producción.
- [ ] T021 Pruebas de extremo a extremo con `HttpTestingController` de los cuatro perfiles de ejemplo (solicitante, aprobador, auditor, sin roles) y de SC-001…SC-005.

**Punto de control B**: SC-001 a SC-005 con prueba automática; `npm run test:ci` y `npm run build` en verde.
