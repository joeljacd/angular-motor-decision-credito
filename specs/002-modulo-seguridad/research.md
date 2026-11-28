# Investigación — 002-modulo-seguridad

## R-01 · Qué existe en el backend

Hoy: `app_user` (id numérico, `sub`, nombre, estado `ACTIVE`/`INACTIVE`) que se llena solo al primer uso y cuyo estado cambia un script; y `admin_role` (roles con solicitar, aprobar, auditar) que cambia por solicitud con
aprobación. **No hay** servicio de usuarios, de perfiles con opciones de menú ni de historial de seguridad. El módulo de seguridad del backend es una spec posterior; este portal define el **contrato propuesto**.

## R-02 · Perfiles y roles

**Decisión del equipo (2026-11-28)**: se mantienen los perfiles (opciones de menú, acciones y módulos) y se agrega una segunda capa con los roles del motor. El perfil dice qué ve y hace la persona en el portal; el rol
dice qué puede pedir, aprobar o auditar en el motor (lo que valida el backend). **Consecuencia**: el backend deberá relacionar perfil → roles; el portal solo ofrece los roles que `/admin/me` reconoce.

## R-03 · Cambios directos con historial

**Decisión**: sin solicitud ni aprobación; cada cambio de seguridad queda en un historial (quién, cuándo, antes y después). **Riesgo**: dejar a la plataforma sin administradores; mitigación: reglas de «último
administrador» y «último perfil con aprobar», aplicadas por el servicio y anticipadas en el portal.

## R-04 · Alta de personas

**Decisión**: pre-alta con búsqueda en el directorio (AD); la persona queda **pendiente** hasta su primer ingreso, y entonces pasa a **activa**. Se puede inactivar a cualquiera, aunque ya exista en el AD. **Consecuencia**:
`app_user` necesita un estado adicional (pendiente) y una pre-alta; hoy solo tiene `ACTIVE`/`INACTIVE` y se crea en el primer uso.

## R-05 · Estructura

Cuatro archivos por componente (P-II) y almacenes con su propio `.spec.ts`; la regla `lint:structure` se extiende a `features/users` y `features/profiles` al terminar la Fase A.
