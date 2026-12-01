import { Profile, User } from '../auth/auth.models';
import {
  applyProfileSave,
  canDeactivateProfile,
  canDeactivateUser,
  canRemoveMember,
  checkProfileSave,
  countActiveAdmins,
  hasActiveApprover,
  isSecurityAdmin,
  leavesEngineWithoutApprover,
  NEW_PROFILE_ID,
  ruleBroken,
  SecurityState,
} from './security-rules';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-005, FR-012, FR-015) · tasks.md (T013)

const profile = (id: number, patch: Partial<Profile> = {}): Profile => ({
  id,
  code: `PRF-${id}`,
  name: `P${id}`,
  description: '',
  status: 'active',
  updatedAt: '',
  options: ['home'],
  roles: [],
  members: [],
  rowVersion: 1,
  ...patch,
});
const user = (username: string, profileId: number | null, patch: Partial<User> = {}): User => ({
  id: username,
  username,
  name: username,
  email: '',
  profile: profileId,
  status: 'active',
  lastAccess: null,
  jobTitle: '',
  rowVersion: 1,
  ...patch,
});

/** 1 = administradores (seguridad), 2 = aprobadores, 3 = consulta. */
const base = (): SecurityState => ({
  profiles: [
    profile(1, {
      options: ['users', 'profiles', 'cap.security.admin'],
      roles: ['audit'],
      members: ['admin1', 'admin2'],
    }),
    profile(2, { roles: ['request', 'approve'], members: ['apro'] }),
    profile(3, { members: ['lector'] }),
  ],
  users: [user('admin1', 1), user('admin2', 1), user('apro', 2), user('lector', 3)],
});

describe('reglas de seguridad', () => {
  it('isSecurityAdmin exige persona activa con perfil activo que tenga cap.security.admin', () => {
    const s = base();
    expect(isSecurityAdmin(s.users[0], s.profiles)).toBe(true);
    expect(isSecurityAdmin(user('x', 1, { status: 'pending' }), s.profiles)).toBe(false);
    expect(isSecurityAdmin(user('x', 2), s.profiles)).toBe(false);
    expect(isSecurityAdmin(user('x', null), s.profiles)).toBe(false);
    expect(
      isSecurityAdmin(user('x', 1), [
        profile(1, { status: 'inactive', options: ['cap.security.admin'] }),
      ]),
    ).toBe(false);
    expect(countActiveAdmins(s)).toBe(2);
  });

  it('hasActiveApprover ignora perfiles inactivos', () => {
    expect(hasActiveApprover(base().profiles)).toBe(true);
    expect(hasActiveApprover([profile(2, { roles: ['approve'], status: 'inactive' })])).toBe(false);
  });

  it('ruleBroken solo bloquea si antes la regla se cumplía', () => {
    const broken: SecurityState = { profiles: [profile(1)], users: [user('a', 1)] };
    expect(ruleBroken(broken, broken)).toBeNull();
  });

  it('canDeactivateUser: no a uno mismo, sí a un administrador si queda otro, no al último', () => {
    const s = base();
    expect(canDeactivateUser(s, 'admin1', 'admin1')).toBe('BA-SEC-SELF');
    expect(canDeactivateUser(s, 'admin2', 'admin1')).toBeNull();
    const oneAdmin = {
      ...s,
      users: s.users.map((u) =>
        u.username === 'admin2' ? { ...u, status: 'inactive' as const } : u,
      ),
    };
    expect(canDeactivateUser(oneAdmin, 'admin1', 'apro')).toBe('BA-SEC-LAST-ADMIN');
    expect(canDeactivateUser(s, 'lector', 'admin1')).toBeNull();
  });

  it('canRemoveMember: no a uno mismo ni al último administrador', () => {
    const s = base();
    expect(canRemoveMember(s, 'admin1', 'admin1')).toBe('BA-SEC-SELF');
    expect(canRemoveMember(s, 'admin2', 'admin1')).toBeNull();
    const oneAdmin = { ...s, users: s.users.filter((u) => u.username !== 'admin2') };
    expect(canRemoveMember(oneAdmin, 'admin1', 'lector')).toBe('BA-SEC-LAST-ADMIN');
  });

  it('canDeactivateProfile: rechaza dejar sin administrador o sin aprobador', () => {
    const s = base();
    expect(canDeactivateProfile(s, 1)).toBe('BA-SEC-LAST-ADMIN');
    expect(canDeactivateProfile(s, 2)).toBe('BA-SEC-LAST-APPROVER');
    expect(canDeactivateProfile(s, 3)).toBeNull();
  });

  it('leavesEngineWithoutApprover detecta quitar «aprobar» al último perfil que lo tiene', () => {
    const s = base();
    expect(leavesEngineWithoutApprover(s, 2, ['request'])).toBe(true);
    expect(leavesEngineWithoutApprover(s, 2, ['request', 'approve'])).toBe(false);
    expect(leavesEngineWithoutApprover(s, 3, [])).toBe(false);
    expect(leavesEngineWithoutApprover(s, NEW_PROFILE_ID, [])).toBe(false);
  });

  it('applyProfileSave mueve a quien venía de otro perfil y deja sin perfil a quien se quita', () => {
    const s = base();
    const after = applyProfileSave(s, 3, { options: ['home'], roles: [], members: ['apro'] });
    expect(after.users.find((u) => u.username === 'apro')?.profile).toBe(3);
    expect(after.users.find((u) => u.username === 'lector')?.profile).toBeNull();
    expect(after.profiles.find((p) => p.id === 2)?.members).toEqual([]);
    const created = applyProfileSave(s, NEW_PROFILE_ID, {
      options: ['home'],
      roles: ['approve'],
      members: ['lector'],
    });
    expect(created.profiles).toHaveLength(4);
    expect(created.users.find((u) => u.username === 'lector')?.profile).toBe(NEW_PROFILE_ID);
  });

  it('checkProfileSave aplica las reglas sobre el resultado completo', () => {
    const s = base();
    const p1 = {
      options: ['users', 'profiles', 'cap.security.admin'] as const,
      roles: ['audit'] as const,
    };
    // quitarse a sí mismo o pasarse a otro perfil
    expect(
      checkProfileSave(
        s,
        1,
        { ...p1, options: [...p1.options], roles: [...p1.roles], members: ['admin2'] },
        'admin1',
      ),
    ).toBe('BA-SEC-SELF');
    expect(
      checkProfileSave(
        s,
        3,
        { options: ['home'], roles: [], members: ['lector', 'admin1'] },
        'admin1',
      ),
    ).toBe('BA-SEC-SELF');
    // quitar cap.security.admin al único perfil administrador
    expect(
      checkProfileSave(
        s,
        1,
        { options: ['users'], roles: ['audit'], members: ['admin1', 'admin2'] },
        'apro',
      ),
    ).toBe('BA-SEC-LAST-ADMIN');
    // quitar «aprobar» al último perfil aprobador
    expect(
      checkProfileSave(
        s,
        2,
        { options: ['home'], roles: ['request'], members: ['apro'] },
        'admin1',
      ),
    ).toBe('BA-SEC-LAST-APPROVER');
    // cambio válido: mover a un lector a otro perfil
    expect(
      checkProfileSave(
        s,
        2,
        { options: ['home'], roles: ['request', 'approve'], members: ['apro', 'lector'] },
        'admin1',
      ),
    ).toBeNull();
    // una persona sin perfil (o yo mismo sin perfil) puede entrar a uno nuevo
    const noProfile = { ...s, users: [...s.users, user('nuevo', null)] };
    expect(
      checkProfileSave(
        noProfile,
        NEW_PROFILE_ID,
        { options: [], roles: [], members: ['nuevo'] },
        'nuevo',
      ),
    ).toBeNull();
  });
});
