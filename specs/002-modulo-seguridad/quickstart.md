# Quickstart — 002-modulo-seguridad

## Con datos simulados

```bash
npm start                      # http://localhost:4200 (mocks)
```

Entrar con `mfcevallos` (administrador con `cap.security.admin`). Menú «Seguridad · Gestión de accesos».

1. **Usuarios**: buscar por texto (con y sin tildes), filtrar por perfil y estado (`pendiente`, `activo`, `inactivo`), paginar, limpiar; forzar error de carga y usar «reintentar».
2. **Pre-alta**: «Agregar usuario» → escribir `amolina` y `amolina@banco.test` → crear; queda **pendiente**, **sin perfil** y con su usuario de red en lugar del nombre. Sin correo o con un correo inválido → error en el campo. Repetir `amolina` → «ya tiene alta» en el campo (sin diálogo de conflicto).
3. **Editar e inactivar**: inactivar y reactivar desde la fila y desde el diálogo. Una persona que nunca entró vuelve a **pendiente**; una que ya entró, a **activa**. La propia fila y el último administrador muestran
   la acción deshabilitada con el motivo.
4. **Perfiles**: crear o editar → se ven todos los módulos con sus opciones y acciones, la capa «Roles del motor» y la lista de usuarios con casillas. Marcar a alguien que tiene otro perfil muestra cuál pierde.
   Guardar muestra el resumen (agregados, quitados, cambian de perfil). Código o nombre repetido → error en el campo.
5. **Reglas**: quitar `approve` al último perfil que lo tiene, quitar del perfil al último administrador o a uno mismo, y desactivar el perfil de los administradores → rechazado con el motivo.
6. **Perfil inactivo**: desactivar un perfil con personas → aviso de cuántas; al confirmar siguen asignadas pero sin menú al entrar con una de ellas (`/admin/me` sin opciones).
7. **Historial**: pestaña «Historial» en Usuarios y en Perfiles; filtrar por persona o perfil y por fechas; cada cambio de los pasos anteriores aparece con quién, cuándo, antes y después.
8. **Solo consulta**: entrar con un usuario cuyo perfil tiene `users`/`profiles` pero no `cap.security.admin` → ve listas e historial, sin botones de cambio.
9. **Sin pre-alta** (spec 001): entrar con un usuario que no está en el simulador → mensaje «comunícate con el administrador».

## Pruebas

```bash
npm run lint:structure         # features/users, features/profiles y shared/ui/data/change-log con sus cuatro archivos
npm run test:ci                # incluye cobertura ≥ 80 % en las carpetas tocadas
npm run build
```
