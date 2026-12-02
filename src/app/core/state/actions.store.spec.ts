import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ActionsApi } from '../api/actions.api';
import { provideTestApp } from '../../testing';
import { ActionsStore } from './actions.store';

// Origen: specs/004-acciones/spec.md (FR-001, FR-002, FR-004, FR-005) · tasks.md (T009)

describe('ActionsStore', () => {
  let store: ActionsStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    store = TestBed.inject(ActionsStore);
  });

  const loaded = () => vi.waitFor(() => expect(store.loaded()).toBe(true));

  it('empieza vacío y sin cargar', () => {
    expect(store.loaded()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBe(false);
    expect(store.actions()).toEqual([]);
  });

  it('load trae las acciones ordenadas por severidad', async () => {
    store.load();
    expect(store.loading()).toBe(true);
    await loaded();
    expect(store.loading()).toBe(false);
    expect(store.actions().map((a) => a.code)).toEqual(['C', 'E', 'B', 'R', 'M']);
  });

  it('no vuelve a pedir si ya cargó, salvo recarga forzada', async () => {
    const spy = vi.spyOn(TestBed.inject(ActionsApi), 'actions');
    store.load();
    await loaded();
    store.load();
    expect(spy).toHaveBeenCalledTimes(1);
    store.load(true);
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
  });

  it('no pide dos veces mientras carga', () => {
    const spy = vi.spyOn(TestBed.inject(ActionsApi), 'actions');
    store.load();
    store.load();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('un error deja la lista vacía y error en true, y se puede reintentar', async () => {
    const api = TestBed.inject(ActionsApi);
    const spy = vi.spyOn(api, 'actions').mockReturnValueOnce(throwError(() => new Error('boom')));
    store.load();
    await vi.waitFor(() => expect(store.error()).toBe(true));
    expect(store.loaded()).toBe(false);
    expect(store.actions()).toEqual([]);
    expect(store.loading()).toBe(false);

    spy.mockReturnValueOnce(of([]));
    store.load(true);
    await vi.waitFor(() => expect(store.loaded()).toBe(true));
    expect(store.error()).toBe(false);
  });

  it('byCode y severityOwner buscan en lo cargado', async () => {
    store.load();
    await loaded();
    expect(store.byCode('E')?.name).toBe('ECA');
    expect(store.byCode('Z')).toBeUndefined();
    expect(store.severityOwner(30)?.code).toBe('B');
    expect(store.severityOwner(30, 'B')).toBeUndefined();
    expect(store.severityOwner(999)).toBeUndefined();
  });

  it('reset vuelve al estado inicial', async () => {
    store.load();
    await loaded();
    store.reset();
    expect(store.actions()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });
});
