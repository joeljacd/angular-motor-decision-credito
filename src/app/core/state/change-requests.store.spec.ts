import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChangeRequest, ChangeRequestsApi } from '../api/change-requests.api';
import { provideTestApp } from '../../testing';
import { ChangeRequestsStore } from './change-requests.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001) · tasks.md (T044)

describe('ChangeRequestsStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestApp() }));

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
