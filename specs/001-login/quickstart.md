# Quickstart — 001-login

## Con datos simulados (desarrollo)

```bash
npm install
npm start                     # http://localhost:4200 (usa mocks)
```

Usuarios de ejemplo: `mfcevallos`, `lmora`, `aperez`, `cruiz` con cualquier contraseña no vacía. Probar: credenciales vacías (se marcan), usuario inexistente (mensaje de incorrectas), éxito (transición y destino),
`/login?returnUrl=https://sitio-externo` (se ignora) y `/login?returnUrl=/flows` (se respeta).

## Pruebas

```bash
npm run lint:structure        # los componentes de features/auth tienen sus cuatro archivos
npm run test:ci               # Vitest: login, boot-overlay, guards, auth.service
npm run build                 # compilación de producción
```

## Contra el servicio real (Fase B)

`environment.useMocks=false` y `apiBaseUrl` del gateway: entrar con el usuario de red del AD; el portal pide el token a `/auth/token` y las capacidades a `/credits/decision-engine/api/v1/admin/me`.
Un usuario sin rol de administración vuelve al login con «no tiene acceso al portal».
