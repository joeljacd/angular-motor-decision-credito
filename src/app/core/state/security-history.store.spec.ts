import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideTestApp } from '../../testing';
import { SecurityHistoryApi } from '../api/security-history.api';
import { I18nService } from '../i18n';
import { describeChange, SecurityHistoryStore } from './security-history.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-011, FR-016) · tasks.md (T014)

describe('SecurityHistoryStore', () => {
  let store: SecurityHistoryStore;
  let api: SecurityHistoryApi;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provideTestApp(), SecurityHistoryStore] });
    store = TestBed.inject(SecurityHistoryStore);
    api = TestBed.inject(SecurityHistoryApi);
  });

  const settled = () => vi.waitFor(() => expect(store.loading()).toBe(false));

  it('init carga la primera página de la entidad', async () => {
    store.init('user');
    expect(store.loading()).toBe(true);
    await settled();
    expect(store.error()).toBe(false);
    expect(store.items().length).toBeGreaterThan(0);
    expect(store.items().every((c) => c.entity === 'user')).toBe(true);
    expect(store.total()).toBe(store.items().length);
  });

  it('filtra por clave y por fechas, y cada filtro vuelve a la página 1', async () => {
    const spy = vi.spyOn(api, 'history');
    store.init('profile');
    store.setPage(2);
    store.setKey('2');
    expect(store.filter()).toMatchObject({ entity: 'profile', key: '2', page: 1 });
    store.setRange('2026-11-01', '');
    expect(store.filter()).toMatchObject({ from: '2026-11-01', to: undefined, page: 1 });
    store.setKey('');
    expect(store.filter().key).toBeUndefined();
    await settled();
    expect(spy).toHaveBeenLastCalledWith({
      entity: 'profile',
      page: 1,
      size: 10,
      from: '2026-11-01',
      to: undefined,
      key: undefined,
    });
  });

  it('vacío: sin resultados con un rango sin cambios', async () => {
    store.init('user');
    store.setRange('2020-01-01', '2020-01-31');
    await settled();
    expect(store.items()).toEqual([]);
    expect(store.total()).toBe(0);
  });

  it('error: lista vacía sin datos viejos y reintento que recupera', async () => {
    store.init('user');
    await settled();
    vi.spyOn(api, 'history').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    store.load();
    await settled();
    expect(store.error()).toBe(true);
    expect(store.items()).toEqual([]);

    vi.spyOn(api, 'history').mockReturnValueOnce(of({ items: [], total: 0 }));
    store.load();
    await settled();
    expect(store.error()).toBe(false);
  });
});

describe('describeChange', () => {
  const t = (key: string) => TestBed.inject(I18nService).t(key);
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestApp() }));

  it('traduce tipo, campos y valores de estado, roles y opciones', () => {
    const user = describeChange(
      {
        id: 1,
        at: 'a',
        by: 'b',
        entity: 'user',
        key: 'x',
        type: 'status',
        before: { status: 'active' },
        after: { status: 'pending' },
      },
      'Ana',
      t,
    );
    expect(user).toEqual({
      id: 1,
      at: 'a',
      by: 'b',
      subject: 'Ana',
      type: 'Estado',
      before: { Estado: 'Activo' },
      after: { Estado: 'Pendiente' },
    });

    const profile = describeChange(
      {
        id: 2,
        at: 'a',
        by: 'b',
        entity: 'profile',
        key: '1',
        type: 'roles',
        before: null,
        after: { roles: ['approve'], options: ['users', 'cap.security.admin'], otro: 1 },
      },
      'Admin',
      t,
    );
    expect(profile.type).toBe('Roles del motor');
    expect(profile.before).toBeNull();
    expect(profile.after).toEqual({
      'Roles del motor': ['Aprobar'],
      'Opciones del menú': ['Usuarios', 'Administrar seguridad'],
      otro: 1,
    });
  });
});
