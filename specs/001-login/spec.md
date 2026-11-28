# Feature Specification: Inicio de sesión y sesión del portal

**Feature Branch**: `feat/001-login-seguridad`

**Created**: 2026-11-28

**Status**: Draft

**Input**: «Lo primero es comenzar por el login y el módulo de seguridad. Separar cada componente en tres archivos (`.ts`, `.html`, estilos) y su `.spec` de pruebas.»

Esta spec cubre el **inicio de sesión** y la **sesión** del portal. El módulo de seguridad (usuarios y perfiles) es la spec `002-modulo-seguridad`.
La pantalla de login y la sesión ya existen con datos simulados (`MockAuthApi`); esta spec fija qué debe hacer contra el servicio de identidad real del banco,
corrige lo que difiere de él y deja el login con su estructura de archivos y sus pruebas.

## Clarifications

### Session 2026-11-28

- Q: ¿Contra qué servicio se autentica el portal? → A: **Auth de la plataforma del banco** (el mismo del gateway): `POST /auth/token` con `grant_type=password`, cliente público
  `credits-decision-engine-frontend` (sin secreto) y las credenciales del AD. Ese servicio valida contra el AD; el portal nunca guarda ni envía la contraseña a otro lugar (FR-002).
- Q: ¿`.scss` o `.sass`? → A: **`.scss`** (el que ya usa todo el proyecto); cada componente: `.ts`, `.html`, `.scss` y `.spec.ts` (FR-014).
- Q: ¿Cómo se mantiene la sesión? → A: **Con el refresh token del servicio de identidad** (vive 8 horas); no se vuelve a pedir la contraseña a los 15 minutos (FR-008).
- Q: ¿Qué ve quien se autentica pero no tiene acceso al portal? → A: **Vuelve al login con el mensaje** de que no tiene acceso; no hay pantalla aparte (FR-005, User Story 2).
- Q: ¿De dónde salen las capacidades del usuario? → A: Del **token** (`roles`) y de `GET /credits/decision-engine/api/v1/admin/me`, que devuelve `user`, `displayName`, `roles`, `canRequest`, `canApprove`,
  `canAudit` y `rolesSealValid` según la tabla de roles del motor. El portal **no inventa** permisos (FR-006).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Entrar con mi usuario de red (Priority: P1)

Una persona del banco abre el portal, escribe su usuario de red y su contraseña y entra a la primera pantalla a la que tiene acceso.

**Why this priority**: sin sesión no hay nada más; es la puerta de todas las pantallas.

**Independent Test**: con el servicio de identidad simulado, entrar con credenciales válidas lleva a la primera pantalla permitida; con credenciales inválidas muestra el error y no abre sesión.

**Acceptance Scenarios**:

1. **Given** un usuario con acceso, **When** escribe usuario y contraseña correctos y envía, **Then** se abre la sesión, se muestra la transición de bienvenida y llega a la primera pantalla permitida (o a la URL de retorno interna que traía).
2. **Given** credenciales incorrectas, **When** envía, **Then** ve «usuario o contraseña incorrectos», la contraseña se limpia, sigue en el login y no queda sesión ni token guardado.
3. **Given** el servicio de identidad no responde o devuelve un error de servidor, **When** envía, **Then** ve un mensaje distinto («no se pudo iniciar sesión, intente de nuevo») y no se confunde con credenciales incorrectas.
4. **Given** usuario o contraseña vacíos, **When** envía, **Then** no se llama al servicio y se marcan los campos requeridos.
5. **Given** un envío en curso, **When** vuelve a enviar, **Then** el segundo envío se ignora.

---

### User Story 2 - Que solo vea lo que me corresponde (Priority: P1)

Tras entrar, el menú y las rutas se arman con lo que el motor dice que la persona puede hacer; si no tiene ninguna capacidad, no entra a nada.

**Why this priority**: el control real está en el backend, pero la pantalla no debe ofrecer lo que luego va a rechazar.

**Independent Test**: con `/admin/me` simulado para un solicitante, un aprobador, un auditor y un usuario sin roles, verificar menú, rutas permitidas y destino tras el login.

**Acceptance Scenarios**:

1. **Given** un usuario con `canRequest`, **When** entra, **Then** ve las pantallas de solicitar y no las exclusivas de aprobar, y viceversa.
2. **Given** un usuario con solo `canAudit`, **When** entra, **Then** ve las pantallas de consulta (historial, integridad) en solo lectura.
3. **Given** un usuario autenticado sin ningún rol de administración o inactivo (token válido, `403` en `/admin/me`), **When** entra, **Then** se descarta la sesión que se abrió, **vuelve al login** y ve el mensaje «no tiene acceso al portal»; no se muestra el menú ni se guarda sesión.
4. **Given** `rolesSealValid=false`, **When** entra, **Then** ve un aviso visible de que la tabla de roles no está sellada y las acciones de aprobar quedan deshabilitadas.
5. **Given** una ruta sin permiso escrita a mano, **When** navega, **Then** va a «sin permiso» (`/403`) y no a un error.

---

### User Story 3 - Mantener y cerrar la sesión (Priority: P2)

La sesión sigue al recargar la pestaña, se renueva sola mientras la persona trabaja y se cierra al salir o cuando el servicio la rechaza.

**Why this priority**: evita pedir la contraseña en cada recarga y evita dejar una sesión viva sin saberlo.

**Independent Test**: simular recarga (rehidratar), token por vencer (renovación) y `401` (cierre).

**Acceptance Scenarios**:

1. **Given** una sesión guardada, **When** recarga la pestaña, **Then** se restaura la sesión y sus capacidades sin pedir la contraseña; si el token ya no es válido, vuelve al login.
2. **Given** un token de acceso próximo a vencer (dura 15 minutos) y un refresh token vigente, **When** se hace una llamada, **Then** se renueva una sola vez aunque haya varias llamadas en paralelo y la llamada original se reintenta.
3. **Given** una respuesta `401` que no se pudo renovar, **When** ocurre, **Then** se cierra la sesión, se vuelve al login y se conserva la URL de retorno (solo si es interna).
4. **Given** el menú de usuario, **When** elige «cerrar sesión», **Then** se borra la sesión local, se revoca el refresh token en el servicio y se vuelve al login.
5. **Given** que alguien abre `/login?returnUrl=https://sitio-externo`, **When** inicia sesión, **Then** se ignora esa URL y entra a la pantalla por defecto.

### Edge Cases

- Usuario con mayúsculas o espacios alrededor: se normaliza (minúsculas, sin espacios) antes de enviar; la contraseña no se modifica.
- Cuenta bloqueada o inactiva en el AD: el servicio responde distinto a «credenciales inválidas»; el portal muestra un mensaje genérico de acceso denegado, sin revelar si el usuario existe.
- Dos pestañas: cerrar sesión en una cierra la otra al volver a usarla.
- Sin conexión: mensaje de conexión, no de credenciales.
- El token y el refresh token nunca se escriben en el log, en la URL ni en `localStorage` (solo `sessionStorage`).
- Modo demostración (mocks): el login acepta los usuarios de ejemplo y se anuncia en pantalla; **no** existe en la compilación de producción.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El portal MUST iniciar sesión con usuario de red y contraseña contra el servicio de identidad del banco (`POST /auth/token`, `grant_type=password`, cliente público del portal) y guardar el token de acceso y el refresh token solo en la sesión de la pestaña.
- **FR-002**: La contraseña MUST viajar solo en esa llamada, por canal seguro, y no persistirse ni registrarse en ningún lugar; el campo se limpia tras cada intento.
- **FR-003**: El portal MUST distinguir y mostrar de forma distinta: credenciales incorrectas (401/400 del servicio), cuenta sin acceso, error del servicio o de red.
- **FR-004**: El portal MUST normalizar el usuario (minúsculas, sin espacios) y exigir ambos campos antes de llamar al servicio; un envío en curso bloquea otro.
- **FR-005**: Tras iniciar sesión MUST consultar `GET …/admin/me` y construir las capacidades de la sesión con su respuesta; si responde `403` o `404`, la sesión se descarta y se **vuelve al login con el mensaje de sin acceso**.
- **FR-006**: Menú, rutas y botones MUST depender solo de las capacidades de la sesión (`canRequest`, `canApprove`, `canAudit`); nunca de datos locales editables.
- **FR-007**: Con `rolesSealValid=false` el portal MUST mostrar el aviso y deshabilitar aprobar.
- **FR-008**: El portal MUST enviar el token de acceso en cada llamada a la API, renovarlo con el refresh token antes de que venza o ante un `401`, una sola vez a la vez, y cerrar la sesión si la renovación falla.
- **FR-009**: Cerrar sesión MUST borrar la sesión local y revocar el refresh token en el servicio (si la revocación falla, igual se cierra localmente).
- **FR-010**: `returnUrl` MUST aceptar solo rutas internas (empiezan con `/`, no con `//`, no apuntan a `/login`).
- **FR-011**: La sesión MUST rehidratarse al recargar sin pedir la contraseña y validarse con `/admin/me`.
- **FR-012**: El modo con datos simulados MUST estar disponible solo fuera de producción y anunciar los usuarios de ejemplo; la compilación de producción no incluye `MockAuthApi`.
- **FR-013**: Todo texto de la pantalla MUST salir del servicio de textos (`i18n`), en español, sin cadenas sueltas en plantillas; los mensajes de error del backend llegan por código y se traducen en el portal.
- **FR-014**: La pantalla de login y cada componente nuevo o tocado por esta spec MUST dividirse en **cuatro archivos**: clase (`.ts`), plantilla (`.html`), estilos (`.scss`) y pruebas (`.spec.ts`); cada uno con pruebas que cubran sus ramas (ver SC-004).

### Key Entities

- **Sesión**: token de acceso, refresh token, expiración, usuario (`sub`, nombre de usuario) y capacidades. Vive solo en la pestaña.
- **Capacidades**: `canRequest`, `canApprove`, `canAudit`, `roles`, `rolesSealValid` (de `/admin/me`).
- **Destino tras el login**: URL de retorno interna o primera pantalla permitida.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de las credenciales incorrectas termina en el mensaje de «incorrectas» y en cero tokens guardados; el 100 % de los fallos de servicio o de red termina en el mensaje distinto (prueba por cada caso).
- **SC-002**: Con N llamadas simultáneas y un token vencido se hace **una** renovación, y las N llamadas terminan con éxito.
- **SC-003**: Cuatro perfiles de ejemplo (solicitante, aprobador, auditor, sin roles) ven exactamente las pantallas que su capacidad permite y ninguna otra, por prueba automática.
- **SC-004**: Cada componente del login cumple la estructura de cuatro archivos y su `.spec.ts` ejercita: creación, cada rama de la plantilla (carga, error, vacío, éxito) y cada salida/entrada pública. Cobertura de líneas del login y la sesión ≥ 80 %.
- **SC-005**: Ninguna contraseña ni token aparece en la consola, en la URL ni en `localStorage` en ninguna prueba de extremo a extremo con el servicio simulado.

## Assumptions

- El servicio de identidad (`/auth/token`) y `GET …/admin/me` son los vigentes del banco y de este proyecto; el contrato del backend no cambia por esta spec.
- Las personas usan el AD; las cuentas de servicio no inician sesión en el portal.
- El portal corre detrás del gateway del banco, en el mismo dominio que la API (sin CORS especial).
- Los textos existentes del login se conservan; solo cambian de lugar al servicio de textos si hoy están sueltos.
- La estructura de archivos: `.ts`, `.html`, `.scss` y `.spec.ts`.
- Esta spec no incluye recuperación de contraseña ni cambio de contraseña: se hacen en el AD.

## Preguntas abiertas

Ninguna: las tres decisiones (estilos, renovación y usuario sin acceso) están resueltas en Clarifications (2026-11-28).
