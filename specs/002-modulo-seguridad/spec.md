# Feature Specification: Módulo de seguridad — usuarios y perfiles

**Feature Branch**: `001-login`

**Created**: 2026-11-28

**Status**: Draft (decisiones del equipo resueltas el 2026-11-28; el backend publicó el servicio el 2026-11-29, ver Clarifications de ese día)

**Input**: «Lo primero es comenzar por el login y el módulo de seguridad. Separar cada componente en tres archivos (`.ts`, `.html`, estilos) y su `.spec` de pruebas.»

Esta spec cubre las pantallas de **Usuarios** y **Perfiles** (menú «Seguridad · Gestión de accesos») y su estructura de componentes. Depende de `001-login`
(sesión y capacidades). Ya existen las dos pantallas con datos simulados (`UsersApi`, `ProfilesApi`, `mock-security`); esta spec fija qué deben hacer contra el
backend real y deja cada componente con sus cuatro archivos y sus pruebas.

## Clarifications

### Session 2026-11-28

- Q: ¿El backend ya tiene servicio de usuarios y perfiles? → A: **No.** Hoy el motor tiene el registro `app_user` (id numérico, `sub`, nombre de usuario, estado `ACTIVE`/`INACTIVE`), que **solo se llena solo** al primer
  uso y cuyo estado se cambia por script de base; y la tabla `admin_role` (roles con `can_request`, `can_approve`, `can_audit`, `active`) que se cambia por solicitud de cambio con aprobación. No hay
  API para listar ni cambiar usuarios, ni «perfiles» con opciones de menú. El módulo de seguridad del backend es una spec posterior (decisión del 2026-11-27). *(Superada el 2026-11-29: el backend ya tiene el servicio, spec 009.)*
- Q: ¿Qué se muestra mientras no exista ese servicio? → A: Las pantallas se construyen **contra un contrato propuesto** (`UsersApi`, `ProfilesApi`) con implementación simulada, y se conectan al backend cuando su spec lo defina. Las
  pantallas no cambian el contrato público actual del motor. *(Superada el 2026-11-29: el contrato vigente es `admin.openapi.yaml` 1.5.0.)*
- Q: ¿Perfiles o roles del motor? → A: **Se mantienen los perfiles**, con sus **opciones de menú, acciones y módulos**, y se agrega **otra capa en la misma pantalla** para los roles del motor
  (**solicitar, aprobar, auditar**), que son los que el backend ya valida (`admin_role`). El perfil define qué ve y hace la persona en el portal; el rol define qué puede pedir, aprobar o auditar en el motor (FR-005, FR-012).
- Q: ¿Los cambios de seguridad pasan por aprobación? → A: **No: son directos y quedan registrados en el historial** (quién, cuándo, qué cambió); sin solicitud (FR-007).
- Q: ¿Se mantiene el alta de personas? → A: **Sí, como pantalla de pre-alta**: el administrador busca a la persona en el directorio (AD) y la da de alta; queda **pendiente de confirmar** hasta que entra con su login contra el AD, y entonces pasa a activa. Desde la misma pantalla se puede **inactivar aunque ya tenga usuario en el AD** (FR-013). *(La búsqueda en el directorio quedó superada el 2026-11-29: la pre-alta pide usuario y correo.)*
- Q: ¿Los estados viajan como texto traducido o como código? → A: **Como código** (`ACTIVE`/`INACTIVE`); el portal los traduce (decisión de la spec 008 del backend).
- Q: ¿Qué permiso deja ver y cuál deja cambiar en Usuarios y Perfiles, y quién es «administrador»? → A: **Ver** = opción de pantalla `users`/`profiles` del perfil; **cambiar** = nueva capacidad `cap.security.admin`; **administrador** = persona activa cuyo perfil tiene `cap.security.admin`. Es independiente de los roles del motor (solicitar, aprobar, auditar) (FR-004, FR-006).
- Q: ¿Qué pasa si alguien entra con su login del AD sin pre-alta? → A: **Se rechaza el ingreso**: solo entra quien tiene pre-alta; no se crea registro y la persona ve un mensaje que le indica **comunicarse con el administrador** (FR-013, FR-014).
- Q: ¿Dónde se asigna o cambia el perfil de una persona? → A: **En «Perfiles»**: al crear o editar un perfil aparecen todos los módulos con sus opciones y acciones para asignar, y la lista de usuarios con una casilla para **asignar o quitar** a cada persona. **Un solo perfil por persona** (marcarla en otro la cambia, previo aviso). «Usuarios» queda solo para crear y editar personas con su estado (FR-005, FR-013, FR-015).
- Q: ¿La spec incluye consultar el historial de cambios de seguridad? → A: **Sí**: una pestaña «Historial» en Usuarios y en Perfiles, filtrable por persona o perfil y por fecha (FR-016).
- Q: ¿Qué pasa con las personas de un perfil que se desactiva? → A: **Siguen asignadas pero sin acceso** mientras el perfil esté inactivo; al reactivarlo recuperan el acceso sin reasignar. Se rechaza desactivarlo si deja al motor sin administrador activo (`cap.security.admin`) o sin perfil con «aprobar» activo (FR-005).

### Session 2026-11-29 (servicio real del backend)

- Q: ¿Ya existe el servicio de usuarios y perfiles? → A: **Sí**: spec 009 del backend, contrato `admin.openapi.yaml` 1.5.0, bajo `{adminApiBaseUrl}/security/*`
  (= `/credits/decision-engine-admin/api/v1/admin/security/*`). Las diferencias con la propuesta del portal están en
  `ba-motor-credito-backend/specs/009-seguridad-usuarios-perfiles/contracts/diferencias-frontend.md` y mandan sobre el contrato propuesto. Supera las dos primeras
  preguntas de la sesión 2026-11-28 (FR-001).
- Q: ¿Cómo es la pre-alta si el backend no consulta el directorio? → A: El diálogo de alta pide **usuario de red y correo, los dos obligatorios** (el backend acepta
  el correo como opcional, pero el portal lo exige porque el token no lo trae); no hay búsqueda en el directorio. El nombre llega con el primer ingreso: mientras
  falte se muestra el usuario de red. Supera la parte de «busca en el directorio» de la sesión 2026-11-28 (FR-013).
- Q: ¿Con qué código responde la pre-alta repetida? → A: `409` `BA-SEC-ALREADY-ENROLLED` (no `422`): el portal lo muestra en el campo y **no** abre el diálogo global
  de conflicto de versión (FR-008).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver y buscar usuarios (Priority: P1)

Un administrador abre «Usuarios», ve quién está habilitado, con qué perfil o rol y desde cuándo, y los filtra por texto, perfil y estado.

**Why this priority**: es la consulta base de seguridad (¿quién puede qué?) y no cambia nada.

**Independent Test**: con `UsersApi` simulado de 30 usuarios, buscar, filtrar, paginar y limpiar.

**Acceptance Scenarios**:

1. **Given** la lista cargada, **When** abre la pantalla, **Then** ve un estado de carga, luego la tabla con usuario, nombre, perfil, estado, último acceso y los totales (pendientes, activos, inactivos).
2. **Given** filtros de texto, perfil y estado, **When** busca, **Then** la tabla muestra solo coincidencias (sin tildes ni mayúsculas) y el contador.
3. **Given** una búsqueda sin resultados, **When** ocurre, **Then** ve el estado vacío con «limpiar filtros».
4. **Given** un error de carga, **When** ocurre, **Then** ve el mensaje de error con «reintentar» y ningún dato viejo.
5. **Given** un usuario cuyo perfil no tiene la opción de pantalla `users`, **When** navega, **Then** va a «sin permiso».

---

### User Story 2 - Crear, editar y cambiar el estado de una persona (Priority: P1)

Un administrador da de alta (pre-alta) a una persona con su usuario de red y su correo, edita sus datos y la desactiva (o reactiva); mientras está inactiva no puede administrar aunque su sesión sea válida.

**Why this priority**: es el control de acceso del motor (quién puede entrar y el estado `INACTIVE` del registro de usuarios).

**Independent Test**: dar de alta, editar, desactivar y reactivar en el simulador y comprobar el cambio, el aviso y el conteo.

**Acceptance Scenarios**:

1. **Given** una persona activa, **When** el administrador pide desactivarla y confirma, **Then** pasa a inactiva, se muestra el aviso y el contador baja.
2. **Given** el propio administrador, **When** intenta desactivarse, **Then** la acción no está disponible (no se puede dejar sin acceso a sí mismo).
3. **Given** que es el último administrador activo (persona activa con `cap.security.admin`), **When** abre sus acciones, **Then** desactivar está deshabilitado con el motivo (y si el servicio lo rechaza igual, se muestra su error).
4. **Given** una desactivación que falla en el servicio, **When** ocurre, **Then** el estado de la fila no cambia y se muestra el error.
5. **Given** un usuario con la opción de pantalla pero sin `cap.security.admin`, **When** abre la pantalla, **Then** los botones de cambio no aparecen.
6. **Given** el diálogo de alta, **When** escribe usuario de red y correo válidos y crea, **Then** la persona aparece como **pendiente**, **sin perfil** y, mientras no tenga nombre, con su usuario de red en lugar del nombre.
7. **Given** el diálogo de alta, **When** deja vacío el usuario o el correo, el correo no es válido o el usuario ya tiene alta, **Then** ve el error en el campo («obligatorio», «correo no válido» o «ya tiene alta») y no se crea nada.
8. **Given** una persona inactiva, **When** se reactiva, **Then** vuelve a **activa** si ya entró alguna vez y a **pendiente** si nunca entró.
9. **Given** el diálogo de edición, **When** cambia el cargo o el estado y guarda, **Then** se aplica; nombre, correo y perfil se muestran en solo lectura.

---

### User Story 3 - Perfiles y sus opciones (Priority: P2)

Un administrador crea o edita un perfil en una sola pantalla: marca los módulos con sus opciones y acciones, los roles del motor y, con una casilla por persona, a quiénes se asigna.

**Why this priority**: ordena el acceso por grupos en vez de persona por persona.

**Independent Test**: crear, editar y desactivar un perfil en el simulador; asignar y quitar personas con su casilla y ver el efecto en ellas.

**Acceptance Scenarios**:

1. **Given** la lista de perfiles, **When** busca por código, nombre, módulo o estado, **Then** ve coincidencias y las opciones de cada perfil agrupadas.
2. **Given** el formulario de perfil (nuevo o en edición), **When** se abre, **Then** muestra todos los módulos con sus opciones y acciones como casillas, y la lista de usuarios con una casilla por persona; al marcar y guardar, el perfil queda con exactamente esas opciones y esas personas.
3. **Given** un perfil usado por personas activas, **When** intenta desactivarlo, **Then** se avisa a cuántas afecta y se pide confirmación; al confirmar, esas personas siguen asignadas pero sin acceso hasta que se reactive, y se rechaza con el motivo si deja al motor sin administrador activo o sin perfil con «aprobar» activo.
4. **Given** un código o nombre repetido, **When** guarda, **Then** el error se muestra en ese campo.
5. **Given** un cambio de perfil o de estado, **When** guarda, **Then** se aplica de inmediato, queda en el historial (quién, cuándo, antes y después) y la pantalla lo refleja sin recargar.
6. **Given** la capa de roles del motor dentro del perfil, **When** marca solicitar, aprobar o auditar, **Then** el perfil las guarda y la persona las recibe en su sesión; quitar «aprobar» al último perfil que la tiene se rechaza con el motivo.
7. **Given** una persona que ya tiene otro perfil, **When** el administrador la marca en este, **Then** se avisa qué perfil pierde y, al confirmar y guardar, queda solo con este.
8. **Given** el propio administrador o el último administrador activo, **When** se intenta quitarlo del perfil que le da `cap.security.admin`, **Then** se rechaza con el motivo.

### Edge Cases

- Perfil sin ninguna opción: se permite solo como «sin acceso» y se avisa.
- Persona con usuario en el AD pero sin pre-alta: no aparece en «Usuarios» y, si intenta entrar, se rechaza el ingreso con el mensaje de comunicarse con el administrador (FR-014). El registro ya no se crea solo en el primer uso.
- Cambio de nombre en el AD: se muestra el nombre vigente; el historial conserva el del momento (no es de esta pantalla).
- Dos administradores cambian a la misma persona a la vez: gana el primero y al segundo se le muestra el conflicto con los datos actuales (`rowVersion`).
- Lista muy larga: paginación en cliente hasta 500 usuarios. La paginación del servicio para más de 500 queda **fuera de alcance** de esta spec (se define con el servicio del backend).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Las pantallas MUST obtener sus datos solo por `UsersApi`, `ProfilesApi` y `SecurityHistoryApi` (implementación simulada y adaptador HTTP contra `{adminApiBaseUrl}/security/*` del backend); ningún componente llama a HTTP directamente.
- **FR-002**: Cada estado (`PENDING`/`ACTIVE`/`INACTIVE`) MUST viajar como código y mostrarse traducido y con su color (`tag`).
- **FR-003**: «Usuarios» MUST permitir buscar por texto (sin tildes ni mayúsculas), filtrar por perfil y estado, paginar y limpiar filtros, con estados de carga, vacío y error con reintento.
- **FR-004**: Desactivar o reactivar a una persona MUST pedir confirmación, deshabilitarse para el propio usuario y para el último administrador activo (persona activa cuyo perfil tiene `cap.security.admin`), y reflejarse sin recargar.
- **FR-005**: «Perfiles» MUST permitir crear, editar y desactivar perfiles con sus opciones agrupadas por módulo (opciones de menú y acciones) y sus roles del motor, y asignarles personas (FR-015), validando código y nombre únicos. Un perfil **inactivo** conserva sus personas pero no les da acceso; desactivarlo MUST rechazarse si deja al motor sin administrador activo (`cap.security.admin`) o sin perfil con «aprobar» activo.
- **FR-006**: Ver «Usuarios» y «Perfiles» MUST depender de la opción de pantalla `users`/`profiles` del perfil; los botones y acciones de cambio (alta, estado, perfiles, roles) MUST mostrarse solo con la capacidad `cap.security.admin`, independiente de los roles del motor.
- **FR-007**: Los cambios de seguridad (alta, estado, perfiles, roles) MUST ser directos y registrarse en el historial; el portal muestra el resultado del servicio y no aplica nada localmente antes de la respuesta.
- **FR-008**: Los errores del servicio MUST llegar como código y mostrarse traducidos; los de validación se muestran en el campo.
- **FR-009**: Todo texto MUST salir del servicio de textos (`i18n`).
- **FR-010**: Cada componente de estas pantallas (página, diálogos, filas y subcomponentes) MUST tener **cuatro archivos**: `.ts`, `.html`, `.scss` y `.spec.ts`; el `.spec.ts` prueba al menos creación, cada rama de la plantilla y cada interacción.
- **FR-011**: Los almacenes (`UsersStore`, `ProfilesStore`, `SecurityHistoryStore`) MUST tener su propio `.spec.ts` (carga, error, filtrado, alta, cambio de estado, conflicto).
- **FR-012**: La pantalla de perfiles MUST tener una segunda capa con los roles del motor (solicitar, aprobar, auditar) y el portal MUST impedir dejar al motor sin ningún perfil con «aprobar» activo.
- **FR-013**: «Usuarios» MUST servir solo para **crear y editar** personas, con su **estado**; el perfil se muestra pero se asigna en «Perfiles» (FR-015). El alta (pre-alta) pide **usuario de red y correo, ambos obligatorios** (correo con formato válido), sin consultar el directorio, y crea a la persona; la persona queda **pendiente** hasta su primer ingreso con el AD y entonces pasa a **activa**; cualquier persona, pendiente o activa, se puede **inactivar**; al **reactivar** vuelve a activa si ya entró alguna vez y a pendiente si nunca entró. Editar cambia el **cargo** y el **estado**; el nombre llega del AD en el primer ingreso y el correo es el de la pre-alta (ambos en solo lectura; sin nombre se muestra el usuario de red).
- **FR-014**: Solo MUST poder entrar quien tiene pre-alta. Un ingreso con usuario del AD sin pre-alta se rechaza sin crear registro, y el portal MUST mostrar, por código de error traducido, el mensaje de comunicarse con el administrador, sin datos personales en el texto.
- **FR-015**: El formulario de perfil (crear o editar) MUST mostrar **todos los módulos** con sus opciones y acciones como casillas para asignarlas, y la **lista de usuarios** con una casilla para asignar o quitar a cada persona de ese perfil. Cada persona tiene **un solo perfil**: marcar a quien ya tiene otro lo cambia a este, previo aviso del perfil que pierde. No se puede quitar del perfil a uno mismo ni dejar sin `cap.security.admin` al último administrador activo. Quitar a alguien de su perfil lo deja **sin perfil (sin acceso)**.
- **FR-016**: «Usuarios» y «Perfiles» MUST tener una pestaña **«Historial»** de solo lectura con los cambios de seguridad (quién, cuándo, qué cambió, antes y después), filtrable por persona (en Usuarios) o perfil (en Perfiles) y por rango de fechas, paginada, con estados de carga, vacío y error con reintento. Se ve con la opción de pantalla (`users`/`profiles`), sin necesidad de `cap.security.admin`. Los datos salen de `SecurityHistoryApi` (contrato propuesto).
### Key Entities

- **Usuario**: número interno (no se muestra), usuario de red, nombre (vacío hasta el primer ingreso), correo (de la pre-alta), cargo, estado (**pendiente**, activo, inactivo), perfil (**uno o ninguno**; sin perfil = sin acceso), último acceso.
- **Perfil**: código, nombre, descripción, estado, opciones de menú y acciones agrupadas por módulo, roles del motor (solicitar, aprobar, auditar) y personas asignadas.
- **Cambio de seguridad (historial)**: fecha y hora, quién lo hizo, sobre qué (persona o perfil), tipo de cambio (alta, estado, opciones, roles, asignación) y valores antes y después.
- **Opción de menú / acción**: clave de pantalla (`users`, `profiles`, …) o de acción del portal (`cap.security.admin`). Solicitar, aprobar y auditar no son opciones: son **roles del motor** del perfil.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de las pantallas y diálogos de seguridad tiene sus cuatro archivos y su `.spec.ts` (verificable con una regla automática en el repositorio).
- **SC-002**: Cobertura de líneas ≥ 80 % en `features/users`, `features/profiles` y sus almacenes.
- **SC-003**: Un administrador encuentra a una persona por usuario o nombre en menos de 10 segundos con 500 usuarios (búsqueda y filtro del lado del cliente sin retraso perceptible).
- **SC-004**: Ninguna acción de cambio queda habilitada para quien no tiene `cap.security.admin` (prueba automática por cada botón).

## Assumptions

- El servicio de usuarios y perfiles es la spec 009 del backend (`admin.openapi.yaml` 1.5.0, `{adminApiBaseUrl}/security/*`). El portal sigue con el simulador hasta conectar el adaptador (tareas de la Fase 7) y la sesión real de la spec 001 (T023).
- El backend ofrece estado `PENDING`, pre-alta sin directorio, rechazo del ingreso sin pre-alta (`BA-SEC-NOT-ENROLLED`), perfiles con opciones, roles y miembros, e historial filtrado (FR-016). Además publica `GET /security/catalog` (12 claves; `m-roles` se retira) y `GET /security/integrity`, que esta spec no usa.
- La estructura de carpetas de la app (`core/`, `shared/ui/`, `layout/`, `features/`) y los aliases (`@core`, `@shared`, `@features`) se mantienen.
- Los textos en español y el código en inglés, como hoy.

## Preguntas abiertas

Ninguna: perfiles, aprobación y alta están resueltas en Clarifications (2026-11-28 y 2026-11-29).
