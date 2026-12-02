import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ChangeRequest, ChangeRequestsApi } from '../api/change-requests.api';
import { provideTestApp } from '../../testing';
import { ChangeRequestsStore } from './change-requests.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001) · tasks.md (T044)
// Origen: specs/003-canales-productos/spec.md (FR-010, FR-013) · tasks.md (T012)

const request = (over: Partial<ChangeRequest>): ChangeRequest => ({
  id: 'SC-1', type: 'Canal', element: '1', action: 'Deshabilitar', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '', entityType: 'CHANNEL', entityKey: '1', operation: 'DISABLE', ...over,
});

describe('ChangeRequestsStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestApp() }));

  it('pide solo las pendientes', () => {
    const list = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'list').mockReturnValue(of([]));
    TestBed.inject(ChangeRequestsStore).load();
    expect(list).toHaveBeenCalledWith({ status: 'pending' });
  });

  describe('cambios sobre solicitudes', () => {
    const NEW = { type: 'Canal', element: '9', action: 'Alta', current: {}, proposed: {}, comment: '' };

    it('crear la agrega al principio de la lista', async () => {
      const store = TestBed.inject(ChangeRequestsStore);
      store.load();
      await vi.waitFor(() => expect(store.loaded()).toBe(true));
      const before = store.items().length;
      const created = await firstValueFrom(store.create(NEW));
      expect(store.items().length).toBe(before + 1);
      expect(store.items()[0].id).toBe(created.id);
    });

    it('cancelar, aprobar y rechazar reemplazan la solicitud por la respuesta; reset deja el almacén vacío', async () => {
      const api = TestBed.inject(ChangeRequestsApi);
      const base = request({ id: 'SC-9' });
      vi.spyOn(api, 'list').mockReturnValue(of([base]));
      const store = TestBed.inject(ChangeRequestsStore);
      store.load();
      vi.spyOn(api, 'cancel').mockReturnValue(of({ ...base, status: 'cancelled' }));
      vi.spyOn(api, 'approve').mockReturnValue(of({ ...base, status: 'approved' }));
      vi.spyOn(api, 'reject').mockReturnValue(of({ ...base, status: 'rejected' }));
      await firstValueFrom(store.cancel('SC-9'));
      expect(store.items()[0].status).toBe('cancelled');
      await firstValueFrom(store.approve('SC-9'));
      expect(store.items()[0].status).toBe('approved');
      await firstValueFrom(store.reject('SC-9', 'no'));
      expect(store.items()[0].status).toBe('rejected');
      store.reset();
      expect(store.items()).toEqual([]);
      expect(store.loaded()).toBe(false);
    });

    it('si la carga falla queda el mensaje de error y no se pisa lo que había', async () => {
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'list').mockReturnValue(throwError(() => ({ status: 500 })));
      const store = TestBed.inject(ChangeRequestsStore);
      store.load();
      expect(store.error()).toBe('No fue posible cargar las solicitudes.');
      expect(store.loading()).toBe(false);
    });
  });

  describe('pendingOf', () => {
    const storeWith = (items: ChangeRequest[]) => {
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'list').mockReturnValue(of(items));
      const store = TestBed.inject(ChangeRequestsStore);
      store.load();
      return store;
    };

    it('reconoce lo pendiente por tipo y clave, no por el texto', () => {
      const pending = request({ id: 'SC-7', element: 'texto distinto' });
      const store = storeWith([pending, request({ id: 'SC-8', entityType: 'CHANNEL_PRODUCT', entityKey: '1/2' })]);
      expect(store.pendingOf('CHANNEL', '1')).toBe(store.items()[0]);
      expect(store.pendingOf('CHANNEL_PRODUCT', '1/2')?.id).toBe('SC-8');
    });

    it('no confunde el mismo código de otro tipo ni otra clave', () => {
      const store = storeWith([request({})]);
      expect(store.pendingOf('PRODUCT', '1')).toBeUndefined();
      expect(store.pendingOf('CHANNEL', '2')).toBeUndefined();
    });

    it('ignora las que ya no están pendientes', () => {
      const store = storeWith([request({ status: 'approved' }), request({ id: 'SC-2', status: 'cancelled' })]);
      expect(store.pendingOf('CHANNEL', '1')).toBeUndefined();
    });
  });

  it('una respuesta que no es una lista (envoltura sin mapear) queda como error y no rompe a quien lee items()', () => {
    const envelope = { success: true, data: { items: [] } } as unknown as ChangeRequest[];
    vi.spyOn(TestBed.inject(ChangeRequestsApi), 'list').mockReturnValue(of(envelope));
    const store = TestBed.inject(ChangeRequestsStore);
    store.load();
    expect(store.items()).toEqual([]);
    expect(store.loaded()).toBe(false);
    expect(store.error()).toBe('No fue posible cargar las solicitudes.');
  });
});
