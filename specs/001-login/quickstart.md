# Quickstart — 001-login

## Con datos simulados (desarrollo)

```bash
npm install
npm start                     # http://localhost:4200 (usa mocks)
```

Usuarios de ejemplo: `mfcevallos`, `lmora`, `aperez`, `cruiz` con cualquier contraseña no vacía. El simulador reproduce cada respuesta del servicio real:

| Caso | Cómo | Mensaje |
|---|---|---|
| Credenciales incorrectas | contraseña `wrong` | «usuario o contraseña incorrectos» |
| Sin pre-alta | un usuario que no está en el simulador (p. ej. `nadie`) | «comunícate con el administrador» |
| Sin acceso | `dandrade` (inactivo) o una persona sin perfil | «no tiene acceso al portal» |
| Éxito | un usuario de ejemplo | transición y destino |

También: credenciales vacías (se marcan), `/login?returnUrl=https://sitio-externo` (se ignora) y `/login?returnUrl=/flows` (se respeta).

## Pruebas

```bash
npm run lint:structure        # los componentes de features/auth tienen sus cuatro archivos
npm run test:ci               # Vitest: login, boot-overlay, guards, auth.service
npm run build                 # compilación de producción: sin simuladores ni usuarios de ejemplo (T020)
grep -rl mfcevallos dist/     # no debe devolver nada
```

## Contra el servicio real de dev (Fase B)

1. `environment.development.ts` ya trae `authBaseUrl: '/auth'` y `adminApiBaseUrl: '/credits/decision-engine-admin/api/v1/admin'` (T023); poner `useMocks: false`.
   Ojo: Usuarios y Perfiles necesitan antes la Fase 7 de la spec 002 (T040, adaptador contra el backend real); hasta entonces esas dos pantallas fallan sin mocks.
2. `npm start`: `ng serve` reenvía `/auth` y `/credits` al gateway de dev (`http://172.18.14.45:5080`) con `proxy.conf.json` (T024). Sin el proxy el navegador
   bloquea las llamadas por CORS (el gateway solo permite `http://172.18.14.45:4200`).
3. Entrar con el usuario de red del AD. El portal pide el token a `/auth/token` y las capacidades a `/credits/decision-engine-admin/api/v1/admin/me`.

Comprobaciones rápidas desde la terminal (sin el portal):

```bash
curl -s http://172.18.14.45:5080/auth/.well-known/openid-configuration          # token_endpoint y revocation_endpoint
curl -s -o /dev/null -w "%{http_code}\n" http://172.18.14.45:5080/credits/decision-engine-admin/api/v1/admin/me   # 401 sin token
curl -s -o /dev/null -w "%{http_code}\n" http://172.18.14.45:5080/credits/decision-engine/api/v1/admin/me         # 404: la administración no va por el motor
```

| Caso | Resultado esperado |
|---|---|
| Contraseña incorrecta | `400 invalid_grant` → «usuario o contraseña incorrectos» |
| Persona sin pre-alta | `403 BA-SEC-NOT-ENROLLED` → «comunícate con el administrador» |
| Persona inactiva o sin perfil, o token sin rol de acceso | `403` → «no tiene acceso al portal» |
| Persona con perfil | menú según `options[]` y capacidades de `/admin/me` |
