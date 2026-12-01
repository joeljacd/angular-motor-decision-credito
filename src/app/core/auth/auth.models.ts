import { OptionKey } from './permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-002, FR-012, FR-013, FR-015) · tasks.md (T003)
// Origen: specs/001-login/spec.md (FR-001, FR-002, FR-007) · tasks.md (T013, T015)

export type ActiveState = 'active' | 'inactive';

/** Estado de una persona: `pending` = pre-alta sin primer ingreso con el directorio activo. */
export type UserStatus = 'pending' | 'active' | 'inactive';

/** Roles del motor (lo que valida el backend): solicitar, aprobar, auditar. */
export type EngineRole = 'request' | 'approve' | 'audit';
export const ENGINE_ROLES: readonly EngineRole[] = ['request', 'approve', 'audit'];

/** Alias histórico (spec 001): los roles de la sesión son los roles del motor. */
export type Role = EngineRole;

export interface Profile {
  id: number;
  code: string;
  name: string;
  description: string;
  status: ActiveState;
  /** dd/MM/yyyy */
  updatedAt: string;
  /** Pantallas y acciones del portal (incluida `cap.security.admin`). */
  options: OptionKey[];
  /** Roles del motor; `roles` ⊆ {`request`, `approve`, `audit`}. */
  roles: EngineRole[];
  /** Usuarios de red asignados (cada persona tiene un solo perfil). */
  members: string[];
  rowVersion: number;
}

export interface User {
  id: string;
  /** Usuario de red (Active Directory), sin dominio. */
  username: string;
  name: string;
  email: string;
  /** Id del perfil: uno o ninguno; sin perfil = sin acceso. */
  profile: number | null;
  status: UserStatus;
  /** "dd/MM/yyyy HH:mm"; null si nunca ingresó. */
  lastAccess: string | null;
  jobTitle: string;
  rowVersion: number;
}

/** Respuesta de `/me`: identidad + capacidades efectivas del usuario autenticado. */
export interface MeInfo {
  id: string;
  name: string;
  /** Iniciales para el avatar. */
  initials: string;
  jobTitle: string;
  email: string;
  profile: string;
  profileActive: boolean;
  userActive: boolean;
  /** Opciones efectivas (vacío si usuario o perfil están inactivos). */
  opts: OptionKey[];
  canRequest: boolean;
  canApprove: boolean;
  canAudit: boolean;
  /** Puede crear y editar usuarios y perfiles (`cap.security.admin`). */
  canAdminSecurity: boolean;
  roles: Role[];
}

/**
 * Sesión del portal: vive solo en `sessionStorage` de la pestaña (nunca en `localStorage`, la URL ni los logs).
 * Los tokens los emite el servicio de identidad (`{authBaseUrl}/token`); la contraseña no se guarda en ningún lado.
 */
export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Vencimiento del token de acceso (ISO). */
  expiresAt: string;
  /** Usuario de red (`preferred_username` del token, o `sub`). */
  userId: string;
  /** Inicio de la sesión (ISO). */
  startedAt: string;
}
