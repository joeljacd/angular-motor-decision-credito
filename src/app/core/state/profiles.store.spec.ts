import { TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { provideTestApp } from '../../testing';
import { ProfilesApi } from '../api/profiles.api';
import { AuthService } from '../auth/auth.service';
import { ProfilesStore } from './profiles.store';
import { UsersStore } from './users.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-007, FR-011, FR-015) · tasks.md (T026)

describe('ProfilesStore', () => {
  let store: ProfilesStore;
  let users: UsersStore;
  let api: ProfilesApi;

  const loaded = async () => {
    store.load();
    users.load();
    await vi.waitFor(() => expect(store.loaded() && users.loaded()).toBe(true));
  };
  const draftOf = (id: number) => {
    const p = store.byId().get(id)!;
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
    store = TestBed.inject(ProfilesStore);
    users = TestBed.inject(UsersStore);
    api = TestBed.inject(ProfilesApi);
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
  });

  it('carga perfiles con sus miembros y resuelve nombres', async () => {
    expect(store.nameOf(1)).toBeNull();
    await loaded();
    expect(store.items()).toHaveLength(5);
    expect(store.byId().get(1)?.members).toContain('mfcevallos');
    expect(store.nameOf(2)).toBe('Aprobador');
    expect(store.nameOf(null)).toBeNull();
  });

  it('error de carga: sin datos viejos y con error', async () => {
    vi.spyOn(api, 'list').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    store.load();
    await vi.waitFor(() => expect(store.error()).toBe(true));
    expect(store.items()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  it('filtra por código o nombre (sin tildes), módulo y estado', async () => {
    await loaded();
    store.setFilters({ q: 'prf-002', module: '', status: '' });
    expect(store.filtered().map((p) => p.id)).toEqual([2]);
    store.setFilters({ q: 'SOLICITADOR', module: '', status: '' });
    expect(store.filtered().map((p) => p.id)).toEqual([3]);
    store.setFilters({ q: '', module: 'security', status: '' });
    expect(store.filtered().map((p) => p.id)).toEqual([1]);
    store.setFilters({ q: '', module: '', status: 'inactive' });
    expect(store.filtered().map((p) => p.id)).toEqual([5]);
    store.clearFilters();
    expect(store.filtered()).toHaveLength(5);
  });

  it('crear con personas: después recarga perfiles y usuarios (el servicio movió a alguien)', async () => {
    await loaded();
    const result = await firstValueFrom(
      store.create({
        code: 'PRF-020',
        name: 'Nuevo',
        description: '',
        options: ['home'],
        roles: [],
        members: ['cruiz'],
      }),
    );
    expect(result.moved).toEqual([{ username: 'cruiz', fromProfile: 4 }]);
    await vi.waitFor(() => expect(users.find('cruiz')?.profile).toBe(result.profile.id));
    await vi.waitFor(() => expect(store.byId().get(result.profile.id)?.members).toEqual(['cruiz']));
  });

  it('editar usa el rowVersion vigente; un error de regla no cambia nada', async () => {
    await loaded();
    const update = vi.spyOn(api, 'update');
    await firstValueFrom(store.update(4, { ...draftOf(4), name: 'Consulta' }));
    expect(update).toHaveBeenCalledWith(4, expect.objectContaining({ name: 'Consulta' }), 1);
    await vi.waitFor(() => expect(store.byId().get(4)?.name).toBe('Consulta'));

    await expect(
      firstValueFrom(store.update(1, { ...draftOf(1), members: [] })),
    ).rejects.toMatchObject({ code: 'BA-SEC-SELF' });
    expect(store.byId().get(1)?.members).toContain('mfcevallos');
  });

  it('inactivar aplica la respuesta; un 409 recarga', async () => {
    await loaded();
    const saved = await firstValueFrom(store.setStatus(4, 'inactive'));
    expect(saved.status).toBe('inactive');
    expect(store.byId().get(4)?.status).toBe('inactive');

    vi.spyOn(api, 'setStatus').mockReturnValueOnce(throwError(() => ({ status: 409 })));
    const list = vi.spyOn(api, 'list');
    await expect(firstValueFrom(store.setStatus(4, 'active'))).rejects.toMatchObject({
      status: 409,
    });
    expect(list).toHaveBeenCalled();
    expect((await firstValueFrom(store.refresh())).length).toBe(5);
  });
});
