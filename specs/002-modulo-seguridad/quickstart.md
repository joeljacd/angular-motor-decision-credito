# Quickstart — 002-modulo-seguridad

## Con datos simulados

```bash
npm start                      # http://localhost:4200 (mocks)
```

Entrar con `mfcevallos` (administrador). Menú «Seguridad · Gestión de accesos».

1. **Usuarios**: buscar por texto (con y sin tildes), filtrar por perfil y estado, paginar, limpiar; error de carga con «reintentar».
2. **Pre-alta**: «Agregar usuario» → buscar `amolina` (existe en el directorio simulado) → elegir perfil → crear; queda **pendiente**. `nadie` → «no existe en el directorio».
3. **Inactivar / reactivar** desde la lista y desde el diálogo; el propio usuario y el último administrador no pueden inactivarse.
4. **Perfiles**: crear con código y nombre únicos; pestaña «Menú y acciones» y pestaña «Roles del motor»; desactivar un perfil usado muestra a cuántas personas afecta.
5. **Historial de seguridad**: cada cambio queda con quién, cuándo, antes y después.

## Pruebas

```bash
npm run lint:structure         # features/users y features/profiles con sus cuatro archivos
npm run test:ci
npm run build
```
