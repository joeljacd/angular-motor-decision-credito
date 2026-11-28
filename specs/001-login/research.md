# Investigación — 001-login

## R-01 · Contra qué servicio se autentica

**Decisión**: el servicio de identidad de la plataforma (`POST /auth/token`, `grant_type=password`, cliente público `credits-decision-engine-frontend`, audiencia `creditos-motordecision-api`). El servicio valida las
credenciales contra el AD del banco (`Auth:CredentialSource=Ldap`); una clave local no sirve. **Alternativas descartadas**: un `/auth/login` propio del portal (no existe) y *authorization code + PKCE* (el cliente de
identidad vigente es el de *password grant*; PKCE queda como mejora si el equipo de identidad lo habilita).

## R-02 · Capacidades

**Decisión**: salen de `GET /credits/decision-engine/api/v1/admin/me` (`canRequest`, `canApprove`, `canAudit`, `roles`, `rolesSealValid`). Un `403` o `404` significa «sin acceso al portal» → se descarta la sesión y se vuelve
al login con el mensaje (decisión del equipo, 2026-11-28).

## R-03 · Renovación de la sesión

**Decisión**: refresh token del servicio de identidad (el token de acceso dura 900 s, el de renovación 28 800 s). Una sola renovación a la vez (el intento en curso se comparte). **Riesgo abierto**: la ruta de revocación del
refresh token al cerrar sesión no está confirmada con el equipo de Auth (tarea T012).

## R-04 · Dónde se guarda la sesión

**Decisión**: `sessionStorage` (se pierde al cerrar la pestaña). Nunca `localStorage`, URL ni logs. El cierre de sesión en otra pestaña se propaga con el evento `storage`.

## R-05 · Mocks

**Decisión**: `MockAuthApi` solo con `environment.useMocks`; el entorno de producción no los incluye. El login anuncia los usuarios de ejemplo únicamente con mocks.

## R-06 · Hallazgo

La plantilla del login usaba `formControlName="usuario"` y el formulario define `username`: el login habría fallado al abrirse. Se corrigió en T001/T003 y la prueba de la pantalla lo cubre.
