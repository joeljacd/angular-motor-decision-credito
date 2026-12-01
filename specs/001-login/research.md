# Investigación — 001-login

## R-01 · Contra qué servicio se autentica

**Decisión**: el servicio de identidad de la plataforma (`POST /auth/token`, `grant_type=password`, cliente público `credits-decision-engine-frontend`, audiencia `creditos-motordecision-api`). El servicio valida las
credenciales contra el AD del banco (`Auth:CredentialSource=Ldap`); una clave local no sirve. **Alternativas descartadas**: un `/auth/login` propio del portal (no existe) y *authorization code + PKCE* (el cliente de
identidad vigente es el de *password grant*; PKCE queda como mejora si el equipo de identidad lo habilita). Verificado en dev (2026-11-29): `{gateway}/auth/.well-known/openid-configuration`
publica `token_endpoint` `/auth/token`, `revocation_endpoint` `/auth/revoke` y `jwks_uri` `/auth/jwks`; credenciales malas → `400 invalid_grant`; cliente desconocido → `401 invalid_client`.

## R-02 · Capacidades

**Decisión**: salen de `GET /credits/decision-engine-admin/api/v1/admin/me` (`canRequest`, `canApprove`, `canAudit`, `roles`). Un `403` o `404` significa «sin acceso al portal» → se descarta la sesión y se vuelve
al login con el mensaje (decisión del equipo, 2026-11-28). El `403` trae `BA-SEC-NOT-ENROLLED` (sin pre-alta) o `BA-SEC-NO-ACCESS` (inactiva o sin perfil); además devuelve
`canAdminSecurity`, `profile` y `options[]` (spec 009 del backend). `rolesSealValid` es obsoleto desde el contrato 1.5.0 y el portal no lo lee (FR-007).

## R-03 · Renovación de la sesión

**Decisión**: refresh token del servicio de identidad (el token de acceso dura 900 s, el de renovación 28 800 s). Una sola renovación a la vez (el intento en curso se comparte). **Revocación**: `POST {gateway}/auth/revoke`
(RFC 7009, `token` + `token_type_hint=refresh_token` + `client_id`), confirmada en el descubrimiento del servicio (T012 resuelta, 2026-11-29).

## R-04 · Dónde se guarda la sesión

**Decisión**: `sessionStorage` (se pierde al cerrar la pestaña). Nunca `localStorage`, URL ni logs. El cierre de sesión en otra pestaña se propaga con el evento `storage`.

## R-05 · Mocks

**Decisión**: `MockAuthApi` solo con `environment.useMocks`; el entorno de producción no los incluye. El login anuncia los usuarios de ejemplo únicamente con mocks.

## R-06 · Hallazgo

La plantilla del login usaba `formControlName="usuario"` y el formulario define `username`: el login habría fallado al abrirse. Se corrigió en T001/T003 y la prueba de la pantalla lo cubre.

## R-07 · Bases de URL y CORS (2026-11-29)

**Decisión**: dos bases por entorno, `authBaseUrl` (`{gateway}/auth`) y `adminApiBaseUrl` (`{gateway}/credits/decision-engine-admin/api/v1/admin`). El backend
separó el motor y la administración en dos servicios (spec 010 del backend): la administración solo responde por su prefijo propio; por
`/credits/decision-engine` las rutas de administración dan `404` y no hay fachada. La base genérica `apiBaseUrl: '/api'` del código actual no existe en ningún
servicio y se reemplaza.

**CORS**: el gateway de dev permite solo el origen `http://172.18.14.45:4200`; desde `http://localhost:4200` el navegador bloquea las llamadas. En
desarrollo se usa el proxy de `ng serve` (`proxy.conf.json` → `http://172.18.14.45:5080` para `/auth` y `/credits`). **Alternativa descartada**: pedir que el
gateway permita `localhost` (abre el CORS de un ambiente compartido para un caso de desarrollo).
