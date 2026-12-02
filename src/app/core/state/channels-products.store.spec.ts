import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ChannelsProductsApi } from '../api/channels-products.api';
import { provideTestApp } from '../../testing';
import { ChannelsProductsStore } from './channels-products.store';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-002, FR-003, FR-004) · tasks.md (T011, T030)

describe('ChannelsProductsStore', () => {
  let store: ChannelsProductsStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    store = TestBed.inject(ChannelsProductsStore);
  });

  const loaded = () => vi.waitFor(() => expect(store.loaded()).toBe(true));

  it('empieza vacío y sin cargar', () => {
    expect(store.loaded()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBe(false);
    expect(store.channels()).toEqual([]);
  });

  it('load trae canales, productos y combinaciones juntos', async () => {
    store.load();
    expect(store.loading()).toBe(true);
    await loaded();
    expect(store.loading()).toBe(false);
    expect(store.channels().length).toBeGreaterThan(0);
    expect(store.products().length).toBeGreaterThan(0);
    expect(store.combos().length).toBeGreaterThan(0);
  });

  it('no vuelve a pedir si ya cargó, salvo recarga forzada', async () => {
    const api = TestBed.inject(ChannelsProductsApi);
    const spy = vi.spyOn(api, 'channels');
    store.load();
    await loaded();
    store.load();
    expect(spy).toHaveBeenCalledTimes(1);
    store.load(true);
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
  });

  it('cellState distingue combinación que no existe, deshabilitada y habilitada', async () => {
    store.load();
    await loaded();
    expect(store.cellState('1', '1')).toBe('on');
    expect(store.cellState('3', '1')).toBe('off');
    expect(store.cellState('1', '3')).toBe('none');
  });

  it('si falla cualquiera de los tres listados, queda el error y ningún dato viejo', async () => {
    store.load();
    await loaded();
    vi.spyOn(TestBed.inject(ChannelsProductsApi), 'products').mockReturnValue(throwError(() => ({ status: 500 })));
    store.load(true);
    await vi.waitFor(() => expect(store.error()).toBe(true));
    expect(store.loaded()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(store.channels()).toEqual([]);
    expect(store.combos()).toEqual([]);
  });

  it('reintentar tras un error vuelve a cargar y limpia el error', async () => {
    const api = TestBed.inject(ChannelsProductsApi);
    const failing = vi.spyOn(api, 'channels').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    store.load();
    await vi.waitFor(() => expect(store.error()).toBe(true));
    failing.mockRestore();
    store.load();
    await loaded();
    expect(store.error()).toBe(false);
  });

  it('reset deja todo como al inicio', async () => {
    store.load();
    await loaded();
    store.reset();
    expect(store.loaded()).toBe(false);
    expect(store.channels()).toEqual([]);
    expect(store.cellState('1', '1')).toBe('none');
  });

  describe('versiones (T030)', () => {
    it('llegan después de los listados y se consultan por canal o producto; un código sin combinaciones tiene 0', async () => {
      store.load();
      await loaded();
      await vi.waitFor(() => expect(store.versions()).not.toBeNull());
      expect(store.versionsOf('channel', '1')).toBe(2);
      expect(store.versionsOf('product', '2')).toBe(5);
      expect(store.versionsOf('channel', '999')).toBe(0);
    });

    it('antes de que lleguen no se conocen (null)', () => {
      expect(store.versionsOf('channel', '1')).toBeNull();
    });

    it('si no se pueden obtener, la pantalla sigue cargada y las versiones quedan en null', async () => {
      vi.spyOn(TestBed.inject(ChannelsProductsApi), 'versionCounts').mockReturnValue(of(null));
      store.load();
      await loaded();
      expect(store.error()).toBe(false);
      expect(store.versionsOf('channel', '1')).toBeNull();
    });

    it('un error al pedir las versiones tampoco hace fallar la pantalla', async () => {
      vi.spyOn(TestBed.inject(ChannelsProductsApi), 'versionCounts').mockReturnValue(throwError(() => ({ status: 500 })));
      store.load();
      await loaded();
      expect(store.error()).toBe(false);
      expect(store.versionsOf('product', '1')).toBeNull();
    });

    it('reset las olvida', async () => {
      store.load();
      await loaded();
      await vi.waitFor(() => expect(store.versions()).not.toBeNull());
      store.reset();
      expect(store.versions()).toBeNull();
    });
  });
});
