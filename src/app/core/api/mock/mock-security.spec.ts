import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { provideTestApp } from '../../../testing';
import { ProfilesApi } from '../profiles.api';
import { SecurityHistoryApi } from '../security-history.api';
import { UsersApi } from '../users.api';
import { MockDb } from './mock-db';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-005, FR-007, FR-012, FR-013, FR-015, FR-016) · tasks.md (T010, T011)
// Origen: specs/001-login/spec.md (FR-005) · tasks.md (T022)
// Origen: specs/002-modulo-seguridad/spec.md (FR-013) · tasks.md (T039)

describe('simulador de seguridad', () => {
  let users: UsersApi;
  let profiles: ProfilesApi;
  let history: SecurityHistoryApi;
  let db: MockDb;

  const fail = <T>(p: Promise<T>) =>
    p.then(
      () => {
        throw new Error('se esperaba un error');
      },
      (e: unknown) => e as { status: number; code?: string; details?: { field: string }[] },
    );
  const userRow = (username: string) => db.users.find((u) => u.username === username)!;
  const profileRow = (id: number) => db.profiles.find((p) => p.id === id)!;
  const draftOf = (id: number) => {
    const p = profileRow(id);
    return {
      code: p.code,
      name: p.name,
      description: p.description,
      options: [...p.options],
      roles: [...p.roles],
      members: [...p.members],
    };
  };

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    users = TestBed.inject(UsersApi);
    profiles = TestBed.inject(ProfilesApi);
    history = TestBed.inject(SecurityHistoryApi);
    db = TestBed.inject(MockDb);
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    await firstValueFrom(profiles.list()); // sincroniza members
  });

  describe('usuarios', () => {
    it('la pre-alta (sin directorio) crea a la persona pendiente, sin perfil ni nombre, con su correo e historial', async () => {
      const created = await firstValueFrom(users.create(' AMolina ', ' amolina@banco.test '));
      expect(created).toMatchObject({
        username: 'amolina',
        name: '',
        email: 'amolina@banco.test',
        status: 'pending',
        profile: null,
        lastAccess: null,
      });
      expect(await fail(firstValueFrom(users.create('AMOLINA', 'otro@banco.test')))).toMatchObject({
        status: 409,
        code: 'BA-SEC-ALREADY-ENROLLED',
      });
      expect(db.securityHistory.at(-1)).toMatchObject({
        entity: 'user',
        key: 'amolina',
        type: 'created',
        by: 'mfcevallos',
      });
    });

    it('el primer ingreso con el directorio pasa la pre-alta a activa (sin perfil todavía: «sin acceso»)', async () => {
      await firstValueFrom(users.create('amolina', 'amolina@banco.test'));
      await expect(firstValueFrom(TestBed.inject(AuthService).login('amolina', 'x'))).rejects.toMatchObject({ reason: 'no-access' });
      expect(userRow('amolina').status).toBe('active');
      expect(userRow('amolina').lastAccess).not.toBeNull();
    });

    it('inactivar y reactivar: vuelve a activa si ya ingresó y a pendiente si nunca ingresó', async () => {
      const lmora = userRow('lmora');
      const off = await firstValueFrom(
        users.update('lmora', { status: 'inactive', rowVersion: lmora.rowVersion }),
      );
      expect(off.status).toBe('inactive');
      const on = await firstValueFrom(
        users.update('lmora', { status: 'active', rowVersion: off.rowVersion }),
      );
      expect(on.status).toBe('active');

      const never = userRow('vparedes'); // inactiva y nunca ingresó
      expect(never.lastAccess).toBeNull();
      const back = await firstValueFrom(
        users.update('vparedes', { status: 'active', rowVersion: never.rowVersion }),
      );
      expect(back.status).toBe('pending');
      expect(db.securityHistory.filter((c) => c.type === 'status').length).toBeGreaterThanOrEqual(
        3,
      );
    });

    it('edita el cargo y registra el cambio de datos', async () => {
      const row = userRow('aperez');
      const saved = await firstValueFrom(
        users.update('aperez', { jobTitle: ' Analista Senior ', rowVersion: row.rowVersion }),
      );
      expect(saved.jobTitle).toBe('Analista Senior');
      expect(db.securityHistory.at(-1)).toMatchObject({
        type: 'data',
        after: { jobTitle: 'Analista Senior' },
      });
    });

    it('rechaza inactivarse a sí mismo, al último administrador y un rowVersion viejo', async () => {
      const me = userRow('mfcevallos');
      expect(
        await fail(
          firstValueFrom(
            users.update('mfcevallos', { status: 'inactive', rowVersion: me.rowVersion }),
          ),
        ),
      ).toMatchObject({ code: 'BA-SEC-SELF' });
      expect(
        await fail(firstValueFrom(users.update('lmora', { status: 'inactive', rowVersion: 999 }))),
      ).toMatchObject({ status: 409 });
      expect(
        await fail(firstValueFrom(users.update('nadie', { status: 'inactive', rowVersion: 1 }))),
      ).toMatchObject({ status: 404 });

      // desde otra sesión, la única administradora no se puede inactivar
      await firstValueFrom(TestBed.inject(AuthService).login('lmora', 'x'));
      expect(
        await fail(
          firstValueFrom(
            users.update('mfcevallos', { status: 'inactive', rowVersion: me.rowVersion }),
          ),
        ),
      ).toMatchObject({ code: 'BA-SEC-LAST-ADMIN' });
    });
  });

  describe('perfiles', () => {
    it('crea un perfil con miembros: mueve a quien tenía otro y registra el historial', async () => {
      const result = await firstValueFrom(
        profiles.create({
          code: ' prf-010 ',
          name: 'Riesgos',
          description: '',
          options: ['home'],
          roles: ['audit'],
          members: ['cruiz', 'sloor'],
        }),
      );
      expect(result.profile).toMatchObject({
        code: 'PRF-010',
        status: 'active',
        members: ['cruiz', 'sloor'],
      });
      expect(result.moved).toEqual([{ username: 'cruiz', fromProfile: 4 }]);
      expect(userRow('sloor').profile).toBe(result.profile.id);
      expect(profileRow(4).members).not.toContain('cruiz');
      expect(
        db.securityHistory
          .filter((c) => c.entity === 'profile' && c.key === String(result.profile.id))
          .map((c) => c.type),
      ).toEqual(['created', 'members']);
    });

    it('código o nombre repetido → 422 BA-SEC-DUPLICATE con los campos', async () => {
      const err = await fail(
        firstValueFrom(
          profiles.create({
            code: 'prf-002',
            name: 'aprobador',
            description: '',
            options: [],
            roles: [],
            members: [],
          }),
        ),
      );
      expect(err).toMatchObject({
        status: 422,
        code: 'BA-SEC-DUPLICATE',
        details: [{ field: 'code' }, { field: 'name' }],
      });
    });

    it('editar en una sola operación: datos, opciones, roles y miembros (quitar deja sin perfil)', async () => {
      const draft = {
        ...draftOf(4),
        name: 'Consulta',
        options: ['home' as const],
        roles: ['audit' as const],
        members: draftOf(4).members.filter((m) => m !== 'cruiz'),
      };
      const result = await firstValueFrom(profiles.update(4, draft, profileRow(4).rowVersion));
      expect(result.removed).toEqual(['cruiz']);
      expect(userRow('cruiz').profile).toBeNull();
      expect(result.profile).toMatchObject({
        name: 'Consulta',
        options: ['home'],
        roles: ['audit'],
      });
      const types = db.securityHistory.filter((c) => c.key === '4').map((c) => c.type);
      expect(types).toEqual(expect.arrayContaining(['data', 'options', 'roles', 'members']));
    });

    it('aplica las reglas al guardar: «aprobar», administrador, uno mismo y rowVersion', async () => {
      // Perfiles 1 y 2 tienen «aprobar»: quitarlo de ambos rompe la regla en el segundo.
      await firstValueFrom(
        profiles.update(2, { ...draftOf(2), roles: ['request'] }, profileRow(2).rowVersion),
      );
      expect(
        await fail(
          firstValueFrom(
            profiles.update(1, { ...draftOf(1), roles: ['request'] }, profileRow(1).rowVersion),
          ),
        ),
      ).toMatchObject({ code: 'BA-SEC-LAST-APPROVER' });
      expect(
        await fail(
          firstValueFrom(
            profiles.update(1, { ...draftOf(1), options: ['home'] }, profileRow(1).rowVersion),
          ),
        ),
      ).toMatchObject({ code: 'BA-SEC-LAST-ADMIN' });
      expect(
        await fail(
          firstValueFrom(
            profiles.update(1, { ...draftOf(1), members: [] }, profileRow(1).rowVersion),
          ),
        ),
      ).toMatchObject({ code: 'BA-SEC-SELF' });
      expect(await fail(firstValueFrom(profiles.update(1, draftOf(1), 999)))).toMatchObject({
        status: 409,
      });
      expect(await fail(firstValueFrom(profiles.update(99, draftOf(1), 1)))).toMatchObject({
        status: 404,
      });
    });

    it('inactivar un perfil conserva a sus personas; se rechaza si deja sin administrador', async () => {
      const off = await firstValueFrom(profiles.setStatus(4, 'inactive', profileRow(4).rowVersion));
      expect(off.status).toBe('inactive');
      expect(off.members).toContain('cruiz');
      expect(userRow('cruiz').profile).toBe(4);
      const on = await firstValueFrom(profiles.setStatus(4, 'active', off.rowVersion));
      expect(on.status).toBe('active');
      expect(
        await fail(firstValueFrom(profiles.setStatus(1, 'inactive', profileRow(1).rowVersion))),
      ).toMatchObject({ code: 'BA-SEC-LAST-ADMIN' });
      expect(await fail(firstValueFrom(profiles.setStatus(4, 'inactive', 1)))).toMatchObject({
        status: 409,
      });
    });
  });

  describe('historial', () => {
    it('filtra por entidad, clave y fechas, del más nuevo al más viejo, y pagina', async () => {
      const all = await firstValueFrom(history.history({ entity: 'user', page: 1, size: 10 }));
      expect(all.items.every((c) => c.entity === 'user')).toBe(true);
      expect(all.items.map((c) => c.id)).toEqual(
        [...all.items.map((c) => c.id)].sort((a, b) => Number(b) - Number(a)),
      );

      const one = await firstValueFrom(
        history.history({ entity: 'user', key: 'sloor', page: 1, size: 10 }),
      );
      expect(one.items.map((c) => c.type)).toEqual(['created']);

      const range = await firstValueFrom(
        history.history({
          entity: 'profile',
          from: '2026-11-10',
          to: '2026-11-15',
          page: 1,
          size: 10,
        }),
      );
      expect(range.items.map((c) => c.id)).toEqual([2]);

      const paged = await firstValueFrom(history.history({ entity: 'user', page: 2, size: 1 }));
      expect(paged.items).toHaveLength(1);
      expect(paged.total).toBe(all.total);
    });
  });
});
