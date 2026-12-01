# Investigación — 002-modulo-seguridad

Actualizada el 2026-11-28 con las aclaraciones de la sesión de `/speckit-clarify` del mismo día (permisos, pre-alta obligatoria, asignación desde Perfiles, historial y perfil inactivo).

## R-01 · Qué existe en el backend

Hoy: `app_user` (id numérico, `sub`, nombre, estado `ACTIVE`/`INACTIVE`) que se llena solo al primer uso y cuyo estado cambia un script; y `admin_role` (roles con solicitar, aprobar, auditar) que cambia por solicitud con
aprobación. **No hay** servicio de usuarios, de perfiles con opciones de menú ni de historial de seguridad. El módulo de seguridad del backend es una spec posterior; este portal define el **contrato propuesto**
([contracts/security-api.md](contracts/security-api.md)).

## R-02 · Perfiles y roles del motor: dos capas separadas

- **Decisión**: el perfil guarda dos listas distintas: `options` (pantallas y acciones del portal, incluida `cap.security.admin`) y `roles` (roles del motor: `request`, `approve`, `audit`). Las claves `cap.request` y
  `cap.approve`, que hoy están mezcladas en `Profile.opts`, pasan a la capa de roles. `MeInfo.canRequest`/`canApprove`/`canAudit` se calculan desde `roles` y ya no desde las pantallas (hoy `canAudit` sale de tener
  `history` o `integrity`).
- **Rationale**: la spec separa «qué ve y hace en el portal» (perfil) de «qué puede pedir, aprobar o auditar en el motor» (rol que valida el backend). Mezclarlas en una lista impide la regla de FR-012.
- **Alternativas**: mantener todo en `opts` con prefijo (`role.approve`): más simple hoy, pero confunde ambas capas en el contrato y en la regla «último perfil con aprobar».
- **Efecto en 001**: `core/auth/me.ts` y `permissions.ts` (compartidos con 001) cambian; las pruebas de guards de 001 deben seguir verdes.

## R-03 · Permiso para ver y para cambiar

- **Decisión**: ver = opción de pantalla `users`/`profiles` (como hoy en `app.routes.ts`); cambiar = nueva capacidad `cap.security.admin` en `CAPABILITY_KEYS` y en el grupo «Seguridad» del catálogo; administrador =
  persona activa cuyo perfil activo tiene `cap.security.admin`. Se expone como `MeInfo.canAdminSecurity`.
- **Rationale**: aclaración 1 de la spec; usa el mecanismo de rutas existente y agrega una sola clave.
- **Alternativas**: usar el rol «auditar» para ver (descartada por el equipo).

## R-04 · Catálogo de módulos, opciones y acciones

- **Decisión**: `PERMISSION_GROUPS` pasa a ser el catálogo de **módulos**, cada uno con `options` (pantallas) y `actions` (capacidades de acción de ese módulo). Hoy la única acción es `cap.security.admin` en el
  módulo Seguridad; el grupo «Capacidades» desaparece porque `cap.request`/`cap.approve` pasan a roles del motor (R-02). Se mueve de `features/profiles/permission-groups.ts` a `core/auth/permission-catalog.ts`,
  porque lo usan Perfiles, `me.ts` y el menú, y una pantalla no puede importar de otra (P-III).
- **Rationale**: FR-015 pide «todos los módulos con sus opciones y acciones»; el catálogo queda en sincronía con `nav.config.ts` por una prueba.
- **Alternativas**: pedir el catálogo al backend (`GET /security/catalog`): correcto a futuro, pero hoy el menú del portal es local; queda anotado en el contrato como opcional.

## R-05 · Alta (pre-alta) y estados

- **Decisión**: la pre-alta crea a la persona **sin perfil** y en `PENDING` (la pantalla Usuarios ya no elige perfil, FR-013). `PENDING` → `ACTIVE` lo hace el backend en el primer ingreso con el AD. Inactivar
  funciona desde `PENDING` o `ACTIVE`. **Reactivar** devuelve a `ACTIVE` si la persona ya entró alguna vez (`lastAccess` no nulo) y a `PENDING` si nunca entró.
- **Rationale**: un estado `ACTIVE` sin ningún ingreso mentiría sobre la confirmación del AD.
- **Alternativas**: reactivar siempre a `ACTIVE` (más simple, pero borra la diferencia entre confirmado y no confirmado).

## R-06 · Ingreso sin pre-alta (impacto en 001-login)

- **Decisión**: el backend rechaza el ingreso de quien no tiene registro con un código propuesto `BA-SEC-NOT-ENROLLED` (HTTP 403) y no crea el registro. El portal lo traduce en el login como «Tu usuario no está
  habilitado en el portal. Comunícate con el administrador.» (sin datos personales). Es un texto y una rama de error en `features/auth` (spec 001); aquí se registra el requisito y la clave i18n.
- **Alternativas**: mostrar «sin permiso» genérico (no orienta a la persona).

## R-07 · Asignación de personas desde el perfil

- **Decisión**: guardar el perfil es **una sola operación** (`PUT /security/profiles/{id}`) que incluye `members` (usuarios de red). El servicio mueve a quien tenía otro perfil y deja **sin perfil** a quien se
  quitó. El portal muestra antes de guardar el resumen: «se agregan N, se quitan M, cambian de perfil K (y de cuál)». Tras guardar recarga `UsersStore`.
- **Rationale**: las reglas «último administrador» y «último perfil con aprobar» se evalúan sobre el resultado completo, de forma atómica; con llamadas sueltas por persona quedarían estados intermedios inválidos.
- **Alternativas**: `PUT /security/profiles/{id}/members` separado (dos operaciones que pueden fallar a medias).

## R-08 · Reglas anticipadas en el portal

- **Decisión**: funciones puras en `core/state/security-rules.ts` (`canDeactivateUser`, `canRemoveMember`, `canDeactivateProfile`, `leavesEngineWithoutApprover`) que usan los dos stores; deshabilitan botones y
  muestran el motivo. El servicio sigue decidiendo (`422` con código) y su error manda.
- **Rationale**: P-VI (el backend decide) y FR-004/FR-012/FR-015 (el portal anticipa).

## R-09 · Historial de seguridad

- **Decisión**: un store `SecurityHistoryStore` en `core/state` y un método `history(filter)` en una nueva API abstracta `SecurityHistoryApi` (`GET /security/history`, paginado por el servicio). La vista es un
  componente de kit `ui-change-log` en `shared/ui/data/` (tabla con quién, cuándo, tipo, antes y después, con filtros de fecha) que reciben las dos páginas; cada página agrega su filtro (persona o perfil).
- **Rationale**: Usuarios y Perfiles no pueden compartir un componente de `features/` (P-III); el componente es genérico (no sabe de seguridad) y la lógica queda en el store.
- **Alternativas**: reutilizar la pantalla «Historial» del motor (`history`): es otra bitácora (firmada y encadenada) con otros filtros y otra capacidad.

## R-10 · Perfil inactivo

- **Decisión**: un perfil `INACTIVE` conserva `members`, pero `buildMeInfo` entrega `opts` y `roles` vacíos a sus personas (ya ocurre hoy con `profileActive`). Desactivarlo se rechaza si deja al motor sin
  administrador activo o sin perfil activo con `approve`.

## R-11 · Estructura

Cuatro archivos por componente (P-II) y stores con su propio `.spec.ts`. `user-dialogs.ts` y `profile-dialogs.ts` (varios componentes con plantilla en línea) se separan; `lint:structure` se extiende a
`features/users`, `features/profiles` y al nuevo `shared/ui/data/change-log` al terminar cada carpeta.

## R-12 · Servicio real del backend (2026-11-29)

- **Decisión**: el adaptador HTTP sigue `admin.openapi.yaml` 1.5.0 (spec 009 del backend) bajo `{adminApiBaseUrl}/security/*`: desenvuelve `{ success, data, error, meta }`,
  mapea `fullName` → `name` y `profile {id, code, name}` → `profile` (id), usa `pageSize` en el historial y `action`/`label` como tipo y sujeto. La pre-alta pide usuario de red
  y correo (obligatorio en el portal, opcional en el backend) y no busca en el directorio, que el backend no ofrece. `BA-SEC-ALREADY-ENROLLED` llega con `409`: el
  interceptor de errores no abre el diálogo global de conflicto cuando el `409` trae ese código. `m-roles` sale del catálogo de opciones de perfil (el backend lo retiró).
- **Rationale**: el backend publicó el servicio con diferencias documentadas en `specs/009-seguridad-usuarios-perfiles/contracts/diferencias-frontend.md`; las clases abstractas
  (`UsersApi`, `ProfilesApi`, `SecurityHistoryApi`) quedan igual salvo `create(username, email)` y la baja de `lookupDirectory`.
- **Alternativas**: pedir al backend un servicio de directorio (descartado por el backend, FR-003 de su spec 009) o dejar el correo opcional (descartado por el equipo).
