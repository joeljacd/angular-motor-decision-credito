import { EngineRole, Profile, User } from '../auth/auth.models';
import { OptionKey } from '../auth/permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-005, FR-012, FR-015) · tasks.md (T013)

/**
 * Reglas de seguridad como funciones puras (research R-08). El servicio decide; el portal las usa para deshabilitar
 * acciones y mostrar el motivo, y el simulador para comportarse como el servicio.
 */
export type SecurityRuleCode = 'BA-SEC-SELF' | 'BA-SEC-LAST-ADMIN' | 'BA-SEC-LAST-APPROVER';

export interface SecurityState {
  users: readonly User[];
  profiles: readonly Profile[];
}

/** Lo que cambia al guardar un perfil. */
export interface ProfileShape {
  options: readonly OptionKey[];
  roles: readonly EngineRole[];
  members: readonly string[];
}

/** Id provisional de un perfil que aún no existe. */
export const NEW_PROFILE_ID = -1;

/** Administrador = persona `active` con perfil `active` que tiene `cap.security.admin`. */
export function isSecurityAdmin(user: User, profiles: readonly Profile[]): boolean {
  const profile = profiles.find((p) => p.id === user.profile);
  return (
    user.status === 'active' &&
    !!profile &&
    profile.status === 'active' &&
    profile.options.includes('cap.security.admin')
  );
}

export function countActiveAdmins(state: SecurityState): number {
  return state.users.filter((u) => isSecurityAdmin(u, state.profiles)).length;
}

/** Hay al menos un perfil activo con el rol «aprobar». */
export function hasActiveApprover(profiles: readonly Profile[]): boolean {
  return profiles.some((p) => p.status === 'active' && p.roles.includes('approve'));
}

/** Primera regla que rompe pasar de `before` a `after`; solo cuenta si antes se cumplía (no bloquea por un estado ya roto). */
export function ruleBroken(before: SecurityState, after: SecurityState): SecurityRuleCode | null {
  if (countActiveAdmins(before) > 0 && countActiveAdmins(after) === 0) return 'BA-SEC-LAST-ADMIN';
  if (hasActiveApprover(before.profiles) && !hasActiveApprover(after.profiles))
    return 'BA-SEC-LAST-APPROVER';
  return null;
}

/** Inactivar a una persona: nunca a uno mismo ni al último administrador. */
export function canDeactivateUser(
  state: SecurityState,
  username: string,
  me: string | undefined,
): SecurityRuleCode | null {
  if (username === me) return 'BA-SEC-SELF';
  return ruleBroken(state, withUser(state, username, { status: 'inactive' }));
}

/** Quitar a una persona de su perfil (queda sin perfil): nunca a uno mismo ni al último administrador. */
export function canRemoveMember(
  state: SecurityState,
  username: string,
  me: string | undefined,
): SecurityRuleCode | null {
  if (username === me) return 'BA-SEC-SELF';
  return ruleBroken(state, withUser(state, username, { profile: null }));
}

/** Inactivar un perfil: sus personas siguen asignadas sin acceso; no puede dejar sin administrador ni sin aprobador. */
export function canDeactivateProfile(
  state: SecurityState,
  profileId: number,
): SecurityRuleCode | null {
  return ruleBroken(state, withProfile(state, profileId, { status: 'inactive' }));
}

/** Cambiar los roles de un perfil deja al motor sin ningún perfil activo con «aprobar». */
export function leavesEngineWithoutApprover(
  state: SecurityState,
  profileId: number,
  roles: readonly EngineRole[],
): boolean {
  const after = state.profiles.some((p) => p.id === profileId)
    ? withProfile(state, profileId, { roles: [...roles] })
    : state;
  return hasActiveApprover(state.profiles) && !hasActiveApprover(after.profiles);
}

/**
 * Estado resultante de guardar un perfil con sus miembros (research R-07): quien se marca pasa a este perfil
 * (aunque tuviera otro) y quien se quita queda sin perfil. `profileId` = `NEW_PROFILE_ID` para uno nuevo (activo).
 */
export function applyProfileSave(
  state: SecurityState,
  profileId: number,
  shape: ProfileShape,
): SecurityState {
  const existing = state.profiles.find((p) => p.id === profileId);
  const next: Profile = {
    ...(existing ?? {
      id: profileId,
      code: '',
      name: '',
      description: '',
      status: 'active',
      updatedAt: '',
      rowVersion: 0,
    }),
    options: [...shape.options],
    roles: [...shape.roles],
    members: [...shape.members],
  };
  const profiles = existing
    ? state.profiles.map((p) => (p.id === profileId ? next : p))
    : [...state.profiles, next];
  const users = state.users.map((u) => {
    if (shape.members.includes(u.username))
      return u.profile === profileId ? u : { ...u, profile: profileId };
    return u.profile === profileId ? { ...u, profile: null } : u;
  });
  return {
    users,
    profiles: profiles.map((p) =>
      p.id === profileId
        ? p
        : { ...p, members: p.members.filter((m) => !shape.members.includes(m)) },
    ),
  };
}

/** Regla que rompe guardar el perfil; cambiar el perfil propio (quitarse o pasarse a otro) es `BA-SEC-SELF`. */
export function checkProfileSave(
  state: SecurityState,
  profileId: number,
  shape: ProfileShape,
  me: string | undefined,
): SecurityRuleCode | null {
  const self = state.users.find((u) => u.username === me);
  if (self) {
    const wasHere = self.profile === profileId;
    const staysHere = shape.members.includes(self.username);
    if (wasHere !== staysHere && (wasHere || self.profile !== null)) return 'BA-SEC-SELF';
  }
  return ruleBroken(state, applyProfileSave(state, profileId, shape));
}

function withUser(state: SecurityState, username: string, patch: Partial<User>): SecurityState {
  return {
    ...state,
    users: state.users.map((u) => (u.username === username ? { ...u, ...patch } : u)),
  };
}

function withProfile(
  state: SecurityState,
  profileId: number,
  patch: Partial<Profile>,
): SecurityState {
  return {
    ...state,
    profiles: state.profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p)),
  };
}
