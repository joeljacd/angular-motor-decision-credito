# Feature Specification: Módulo de seguridad — usuarios y perfiles

**Feature Branch**: `feat/001-login-seguridad`

**Created**: 2026-11-28

**Status**: Draft (decisiones del equipo resueltas el 2026-11-28; el servicio de backend sigue pendiente, ver Assumptions)

**Input**: «Lo primero es comenzar por el login y el módulo de seguridad. Separar cada componente en tres archivos (`.ts`, `.html`, estilos) y su `.spec` de pruebas.»

Esta spec cubre las pantallas de **Usuarios** y **Perfiles** (menú «Seguridad · Gestión de accesos») y su estructura de componentes. Depende de `001-login`
(sesión y capacidades). Ya existen las dos pantallas con datos simulados (`UsersApi`, `ProfilesApi`, `mock-security`); esta spec fija qué deben hacer contra el
backend real y deja cada componente con sus cuatro archivos y sus pruebas.

## Clarifications

### Session 2026-11-28

- Q: ¿El backend ya tiene servicio de usuarios y perfiles? → A: **No.** Hoy el motor tiene el registro `app_user` (id numérico, `sub`, nombre de usuario, estado `ACTIVE`/`INACTIVE`), que **solo se llena solo** al primer
  uso y cuyo estado se cambia por script de base; y la tabla `admin_role` (roles con `can_request`, `can_approve`, `can_audit`, `active`) que se cambia por solicitud de cambio con aprobación. No hay
  API para listar ni cambiar usuarios, ni «perfiles» con opciones de menú. El módulo de seguridad del backend es una spec posterior (decisión del 2026-11-27).
- Q: ¿Qué se muestra mientras no exista ese servicio? → A: Las pantallas se construyen **contra un contrato propuesto** (`UsersApi`, `ProfilesApi`) con implementación simulada, y se conectan al backend cuando su spec lo defina. Las
  pantallas no cambian el contrato público actual del motor.
- Q: ¿Perfiles o roles del motor? → A: **Se mantienen los perfiles**, con sus **opciones de menú, acciones y módulos**, y se agrega **otra capa en la misma pantalla** para los roles del motor
  (**solicitar, aprobar, auditar**), que son los que el backend ya valida (`admin_role`). El perfil define qué ve y hace la persona en el portal; el rol define qué puede pedir, aprobar o auditar en el motor (FR-005, FR-012).
- Q: ¿Los cambios de seguridad pasan por aprobación? → A: **No: son directos y quedan registrados en el historial** (quién, cuándo, qué cambió); sin solicitud (FR-007).
- Q: ¿Se mantiene el alta de personas? → A: **Sí, como pantalla de pre-alta**: el administrador busca a la persona en el directorio (AD) y la da de alta; queda **pendiente de confirmar** hasta que entra con su login contra el AD, y entonces pasa a activa. Desde la misma pantalla se puede **inactivar aunque ya tenga usuario en el AD** (FR-013).
- Q: ¿Los estados viajan como texto traducido o como código? → A: **Como código** (`ACTIVE`/`INACTIVE`); el portal los traduce (decisión de la spec 008 del backend).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver y buscar usuarios (Priority: P1)

Un administrador abre «Usuarios», ve quién está habilitado, con qué perfil o rol y desde cuándo, y los filtra por texto, perfil y estado.

**Why this priority**: es la consulta base de seguridad (¿quién puede qué?) y no cambia nada.

**Independent Test**: con `UsersApi` simulado de 30 usuarios, buscar, filtrar, paginar y limpiar.

**Acceptance Scenarios**:

1. **Given** la lista cargada, **When** abre la pantalla, **Then** ve un estado de carga, luego la tabla con usuario, nombre, perfil, estado, último acceso y los totales (activos, inactivos).
2. **Given** filtros de texto, perfil y estado, **When** busca, **Then** la tabla muestra solo coincidencias (sin tildes ni mayúsculas) y el contador.
3. **Given** una búsqueda sin resultados, **When** ocurre, **Then** ve el estado vacío con «limpiar filtros».
4. **Given** un error de carga, **When** ocurre, **Then** ve el mensaje de error con «reintentar» y ningún dato viejo.
5. **Given** un usuario sin la capacidad de consultar seguridad, **When** navega, **Then** va a «sin permiso».

---

### User Story 2 - Activar y desactivar a una persona (Priority: P1)

Un administrador desactiva (o reactiva) a una persona; mientras está inactiva no puede administrar aunque su sesión sea válida.

**Why this priority**: es el control de acceso del motor (estado `INACTIVE` del registro de usuarios).

**Independent Test**: desactivar y reactivar en el simulador y comprobar el cambio, el aviso y el conteo.

**Acceptance Scenarios**:

1. **Given** una persona activa, **When** el administrador pide desactivarla y confirma, **Then** pasa a inactiva, se muestra el aviso y el contador baja.
2. **Given** el propio administrador, **When** intenta desactivarse, **Then** la acción no está disponible (no se puede dejar sin acceso a sí mismo).
3. **Given** que es el último administrador activo, **When** intenta desactivarlo, **Then** se rechaza con el motivo.
4. **Given** una desactivación que falla en el servicio, **When** ocurre, **Then** el estado de la fila no cambia y se muestra el error.
5. **Given** un usuario con solo consulta, **When** abre la pantalla, **Then** los botones de cambio no aparecen.

---

### User Story 3 - Perfiles y sus opciones (Priority: P2)

Un administrador define qué opciones de menú y capacidades tiene cada perfil y los asigna a personas.

**Why this priority**: ordena el acceso por grupos en vez de persona por persona; depende de decidir cómo se relaciona con los roles del motor.

**Independent Test**: crear, editar y desactivar un perfil en el simulador; ver el efecto en las personas con ese perfil.

**Acceptance Scenarios**:

1. **Given** la lista de perfiles, **When** busca por código, nombre, sección o estado, **Then** ve coincidencias y las opciones de cada perfil agrupadas.
2. **Given** el formulario de perfil, **When** marca opciones y guarda, **Then** el perfil queda con exactamente esas opciones y el cambio se refleja en las personas asignadas.
3. **Given** un perfil usado por personas activas, **When** intenta desactivarlo, **Then** se avisa a cuántas afecta y se pide confirmación.
6. **Given** la capa de roles del motor dentro del perfil, **When** marca solicitar, aprobar o auditar, **Then** el perfil las guarda y la persona las recibe en su sesión; quitar «aprobar» al último perfil que la tiene se rechaza con el motivo.
4. **Given** un código o nombre repetido, **When** guarda, **Then** el error se muestra en ese campo.
5. **Given** un cambio de perfil o de estado, **When** guarda, **Then** se aplica de inmediato, queda en el historial (quién, cuándo, antes y después) y la pantalla lo refleja sin recargar.

### Edge Cases

- Perfil sin ninguna opción: se permite solo como «sin acceso» y se avisa.
- Persona dada de alta en el AD pero que nunca entró: no aparece hasta su primer uso (el registro se crea solo).
- Cambio de nombre en el AD: se muestra el nombre vigente; el historial conserva el del momento (no es de esta pantalla).
- Dos administradores cambian a la misma persona a la vez: gana el primero y al segundo se le muestra el conflicto con los datos actuales (`rowVersion`).
- Lista muy larga: paginación en cliente hasta 500; más allá, paginación del servicio.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Las pantallas MUST obtener sus datos solo por `UsersApi` y `ProfilesApi` (contrato propuesto, implementación simulada hoy); ningún componente llama a HTTP directamente.
- **FR-002**: Cada estado (`ACTIVE`/`INACTIVE`) MUST viajar como código y mostrarse traducido y con su color (`tag`).
- **FR-003**: «Usuarios» MUST permitir buscar por texto (sin tildes ni mayúsculas), filtrar por perfil y estado, paginar y limpiar filtros, con estados de carga, vacío y error con reintento.
- **FR-004**: Desactivar o reactivar a una persona MUST pedir confirmación, deshabilitarse para el propio usuario y para el último administrador activo, y reflejarse sin recargar.
- **FR-005**: «Perfiles» MUST permitir crear, editar y desactivar perfiles con sus opciones agrupadas por sección y capacidades, validando código y nombre únicos.
- **FR-006**: Los botones de cambio MUST mostrarse solo con la capacidad de administrar seguridad; la consulta se permite con la capacidad de auditar.
- **FR-007**: Los cambios de seguridad (alta, estado, perfiles, roles) MUST ser directos y registrarse en el historial; el portal muestra el resultado del servicio y no aplica nada localmente antes de la respuesta.
- **FR-008**: Los errores del servicio MUST llegar como código y mostrarse traducidos; los de validación se muestran en el campo.
- **FR-009**: Todo texto MUST salir del servicio de textos (`i18n`).
- **FR-010**: Cada componente de estas pantallas (página, diálogos, filas y subcomponentes) MUST tener **cuatro archivos**: `.ts`, `.html`, `.scss` y `.spec.ts`; el `.spec.ts` prueba al menos creación, cada rama de la plantilla y cada interacción.
- **FR-012**: La pantalla de perfiles MUST tener una segunda capa con los roles del motor (solicitar, aprobar, auditar) y el portal MUST impedir dejar al motor sin ningún perfil con «aprobar» activo.
- **FR-013**: «Usuarios» MUST ofrecer el alta (pre-alta): buscar en el directorio por usuario de red, elegir perfil y crear; la persona queda **pendiente** hasta su primer ingreso con el AD y entonces pasa a **activa**; cualquier persona, pendiente o activa, se puede **inactivar** (y reactivar).
- **FR-011**: Los almacenes (`UsersStore`, `ProfilesStore`) MUST tener su propio `.spec.ts` (carga, error, filtrado, alta, cambio de estado, conflicto).

### Key Entities

- **Usuario**: número interno (no se muestra), usuario de red, nombre, estado (**pendiente**, activo, inactivo), perfil, último acceso.
- **Perfil**: código, nombre, descripción, estado, opciones de menú, acciones y módulos, y roles del motor (solicitar, aprobar, auditar).
- **Opción de menú / capacidad**: clave de pantalla o de acción (`cap.request`, `cap.approve`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de las pantallas y diálogos de seguridad tiene sus cuatro archivos y su `.spec.ts` (verificable con una regla automática en el repositorio).
- **SC-002**: Cobertura de líneas ≥ 80 % en `features/users`, `features/profiles` y sus almacenes.
- **SC-003**: Un administrador encuentra a una persona por usuario o nombre en menos de 10 segundos con 500 usuarios (búsqueda y filtro del lado del cliente sin retraso perceptible).
- **SC-004**: Ninguna acción de cambio queda habilitada para quien solo tiene consulta (prueba automática por cada botón).

## Assumptions

- El servicio de usuarios y perfiles del backend es otra spec; hasta entonces se usa el simulador y el contrato es una **propuesta** que se confirma con el backend.
- **Lo que el backend deberá ofrecer** (a registrar en su spec de seguridad): estado **pendiente** además de activo/inactivo en `app_user` (hoy solo `ACTIVE`/`INACTIVE`), pre-alta de personas con búsqueda en el directorio, perfiles con opciones y la relación perfil → roles del motor, e historial de los cambios de seguridad. Nada de esto cambia el contrato público actual.
- La estructura de carpetas de la app (`core/`, `shared/ui/`, `layout/`, `features/`) y los aliases (`@core`, `@shared`, `@features`) se mantienen.
- Los textos en español y el código en inglés, como hoy.

## Preguntas abiertas

Ninguna de decisión del equipo: perfiles, aprobación y alta están resueltas en Clarifications (2026-11-28). Pendiente solo lo que el backend deba ofrecer (ver Assumptions).
