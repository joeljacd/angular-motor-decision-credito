import { Profile, User } from './auth.models';
import { buildMeInfo, initials } from './me';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-006, FR-012) · tasks.md (T006)

const profile = (patch: Partial<Profile> = {}): Profile => ({
  id: 1,
  code: 'PRF-001',
  name: 'Administrador',
  description: '',
  status: 'active',
  updatedAt: '01/11/2026',
  options: ['home', 'users', 'cap.security.admin'],
  roles: ['request', 'approve', 'audit'],
  members: ['ana'],
  rowVersion: 1,
  ...patch,
});
const user = (patch: Partial<User> = {}): User => ({
  id: 'ana',
  username: 'ana',
  name: 'Ana María Pérez',
  email: 'ana@bancoamazonas.ec',
  profile: 1,
  status: 'active',
  lastAccess: '22/11/2026 10:00',
  jobTitle: '',
  rowVersion: 1,
  ...patch,
});

describe('buildMeInfo', () => {
  it('persona y perfil activos: opciones, roles y capacidades salen del perfil', () => {
    const me = buildMeInfo(user(), profile());
    expect(me.opts).toEqual(['home', 'users', 'cap.security.admin']);
    expect(me.roles).toEqual(['request', 'approve', 'audit']);
    expect(me).toMatchObject({
      canRequest: true,
      canApprove: true,
      canAudit: true,
      canAdminSecurity: true,
      userActive: true,
      profileActive: true,
    });
    expect(me.jobTitle).toBe('—');
    expect(me.initials).toBe('AP');
  });

  it('cada rol del motor se refleja por separado y ya no depende de las pantallas', () => {
    const onlyAudit = buildMeInfo(user(), profile({ roles: ['audit'], options: ['home'] }));
    expect(onlyAudit).toMatchObject({
      canRequest: false,
      canApprove: false,
      canAudit: true,
      canAdminSecurity: false,
    });
    const screensWithoutRoles = buildMeInfo(
      user(),
      profile({ roles: [], options: ['history', 'integrity'] }),
    );
    expect(screensWithoutRoles.canAudit).toBe(false);
  });

  it.each([
    ['pendiente', user({ status: 'pending' })],
    ['inactiva', user({ status: 'inactive' })],
  ])('persona %s: sin opciones ni roles', (_label, who) => {
    const me = buildMeInfo(who, profile());
    expect(me.opts).toEqual([]);
    expect(me.roles).toEqual([]);
    expect(me.userActive).toBe(false);
    expect(me.canAdminSecurity).toBe(false);
  });

  it('perfil inactivo: la persona sigue asignada pero sin acceso', () => {
    const me = buildMeInfo(user(), profile({ status: 'inactive' }));
    expect(me.profile).toBe('Administrador');
    expect(me.profileActive).toBe(false);
    expect(me.opts).toEqual([]);
    expect(me.canApprove).toBe(false);
  });

  it('sin perfil: «Sin perfil» y sin acceso', () => {
    const me = buildMeInfo(user({ profile: null }), undefined);
    expect(me.profile).toBe('Sin perfil');
    expect(me.opts).toEqual([]);
    expect(me.roles).toEqual([]);
  });

  it('initials usa la primera y la última palabra', () => {
    expect(initials('  Luis  ')).toBe('L');
    expect(initials('María Fernanda Cevallos')).toBe('MC');
  });
});
