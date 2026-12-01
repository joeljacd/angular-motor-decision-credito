import { MeInfo, Profile, User } from './auth.models';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-006, FR-012) · tasks.md (T006)

/**
 * Construye el `/me` efectivo a partir de usuario + perfil (usado por los mocks; el backend real lo entrega ya armado).
 * Opciones y roles solo cuentan si la persona y su perfil están activos; un perfil inactivo conserva a sus personas sin acceso.
 */
export function buildMeInfo(user: User, profile: Profile | undefined): MeInfo {
  const profileActive = !!profile && profile.status === 'active';
  const userActive = user.status === 'active';
  const granted = userActive && profileActive;
  const opts = granted ? [...profile!.options] : [];
  const roles = granted ? [...profile!.roles] : [];

  return {
    id: user.username,
    name: user.name,
    initials: initials(user.name),
    jobTitle: user.jobTitle || '—',
    email: user.email,
    profile: profile?.name ?? 'Sin perfil',
    profileActive,
    userActive,
    opts,
    canRequest: roles.includes('request'),
    canApprove: roles.includes('approve'),
    canAudit: roles.includes('audit'),
    canAdminSecurity: opts.includes('cap.security.admin'),
    roles,
  };
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
