import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { provideTestApp } from '../../testing';
import { UsersApi } from '../api/users.api';
import { AuthService } from '../auth/auth.service';
import { User } from '../auth/auth.models';
import { UsersStore } from './users.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-003, FR-004, FR-007, FR-011, FR-013, SC-003) · tasks.md (T016, T022, T035, T039)

const person = (i: number, patch: Partial<User> = {}): User => ({
  id: `u${i}`,
  username: `u${i}`,
  name: `Persona ${i}`,
  email: '',
  profile: (i % 3) + 1,
  status: 'active',
  lastAccess: null,
  jobTitle: '',
  rowVersion: 1,
  ...patch,
});

describe('UsersStore', () => {
  let store: UsersStore;
  let api: UsersApi;

  const loaded = async () => {
    store.load();
    await vi.waitFor(() => expect(store.loaded()).toBe(true));
  };

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    store = TestBed.inject(UsersStore);
    api = TestBed.inject(UsersApi);
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
  });

  it('carga: estado de carga, luego datos, totales por estado y no recarga sin force', async () => {
    const list = vi.spyOn(api, 'list');
    store.load();
    expect(store.loading()).toBe(true);
    await vi.waitFor(() => expect(store.loaded()).toBe(true));
    expect(store.loading()).toBe(false);
    expect(store.counts()).toMatchObject({ pending: 1, inactive: 3 });
    expect(store.counts().total).toBe(store.items().length);
    store.load();
    expect(list).toHaveBeenCalledTimes(1);
    expect(store.nameOf('lmora')).toBe('Luis Mora');
    expect(store.nameOf('desconocido')).toBe('desconocido');
    expect(store.nameOf(undefined)).toBe('—');
  });

  it('error de carga: sin datos viejos y con error; reintentar recupera', async () => {
    await loaded();
    vi.spyOn(api, 'list').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    store.load(true);
    await vi.waitFor(() => expect(store.error()).toBe(true));
    expect(store.items()).toEqual([]);
    store.load(true);
    await vi.waitFor(() => expect(store.loaded()).toBe(true));
    expect(store.error()).toBe(false);
  });

  it('filtra por texto sin tildes ni mayúsculas, perfil (incluido «sin perfil») y estado; vuelve a la página 1', async () => {
    await loaded();
    store.setPage(3);
    store.setFilters({ q: 'LUCIA', profile: '', status: '' });
    expect(store.page()).toBe(1);
    expect(store.filtered().map((u) => u.name)).toEqual(['Lucía Espinoza']);
    store.setFilters({ q: '', profile: 'none', status: '' });
    expect(store.filtered().map((u) => u.username)).toEqual(['sloor']);
    store.setFilters({ q: '', profile: '1', status: '' });
    expect(store.filtered().every((u) => u.profile === 1)).toBe(true);
    store.setFilters({ q: '', profile: '', status: 'inactive' });
    expect(store.filtered()).toHaveLength(3);
    store.clearFilters();
    expect(store.filtered()).toHaveLength(store.items().length);
  });

  it('pagina en el cliente y el tamaño reinicia la página', async () => {
    await loaded();
    store.setSize(5);
    expect(store.pageItems()).toHaveLength(5);
    store.setPage(2);
    expect(store.pageItems()[0]).toBe(store.filtered()[5]);
    store.setSize(10);
    expect(store.page()).toBe(1);
  });

  it('500 usuarios: el filtro devuelve exactamente las coincidencias y se recalcula sin llamar al servicio (SC-003)', async () => {
    const many = Array.from({ length: 500 }, (_, i) =>
      person(i, i === 437 ? { name: 'Néstor Ñúñez', status: 'pending' } : {}),
    );
    const list = vi.spyOn(api, 'list').mockReturnValue(of(many));
    await loaded();
    store.setFilters({ q: 'nunez', profile: '', status: 'pending' });
    expect(store.filtered().map((u) => u.username)).toEqual(['u437']);
    store.setFilters({ q: 'u43', profile: '', status: '' });
    expect(store.filtered().map((u) => u.username)).toEqual([
      'u43',
      ...Array.from({ length: 10 }, (_, i) => `u43${i}`),
    ]);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('pre-alta con usuario y correo: agrega a la persona pendiente con la respuesta del servicio', async () => {
    await loaded();
    const created = await firstValueFrom(store.create(' AMOLINA ', ' amolina@banco.test '));
    expect(created).toMatchObject({ username: 'amolina', email: 'amolina@banco.test', status: 'pending' });
    expect(store.find('amolina')).toEqual(created);
    // Sin nombre (llega con el primer ingreso): se muestra el usuario de red.
    expect(store.nameOf('amolina')).toBe('amolina');
  });

  it('cambio de estado: aplica solo la respuesta del servicio y recalcula los totales', async () => {
    await loaded();
    const before = store.counts().inactive;
    const pending = firstValueFrom(store.setStatus('lmora', 'inactive'));
    expect(store.find('lmora')?.status).toBe('active'); // nada local antes de la respuesta
    await pending;
    expect(store.find('lmora')?.status).toBe('inactive');
    expect(store.counts().inactive).toBe(before + 1);
  });

  it('regla del servicio: la fila no cambia y el error llega al llamador', async () => {
    await loaded();
    await expect(firstValueFrom(store.setStatus('mfcevallos', 'inactive'))).rejects.toMatchObject({
      code: 'BA-SEC-SELF',
    });
    expect(store.find('mfcevallos')?.status).toBe('active');
  });

  it('conflicto 409: recarga la lista para mostrar los datos actuales', async () => {
    await loaded();
    vi.spyOn(api, 'update').mockReturnValueOnce(throwError(() => ({ status: 409 })));
    const list = vi.spyOn(api, 'list');
    await expect(firstValueFrom(store.update('lmora', { jobTitle: 'x' }))).rejects.toMatchObject({
      status: 409,
    });
    expect(list).toHaveBeenCalled();
    const fresh = await firstValueFrom(store.refresh());
    expect(fresh.length).toBe(store.items().length);
  });
});
