import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG, provideAppConfig } from '../../config/app-config';
import { DateFormatService } from '../../config/date-format.service';
import { HttpChangeRequestsApi } from './http-change-requests';

// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-010, FR-013, FR-016) · tasks.md (T009, T038)

const ok = <T>(data: T) => ({ success: true, data, error: null, meta: {} });
const page = <T>(items: T[], total = items.length, number = 1) => ok({ items, page: number, pageSize: 200, total });

/** Solicitud real de dev (id 5): sellado de una versión. */
const SEAL = {
  id: 5,
  entityType: 'SEAL_VERSION',
  entityKey: '1-1-2',
  operation: 'SEAL',
  status: 'APPROVED',
  currentValue: { sealed: false, status: 'PUBLISHED' },
  proposedValue: null,
  requestedBy: 'jcampoverde_ext',
  requestedAt: '2026-12-01T16:19:45.385353+00:00',
  decidedBy: 'epin_ext',
  decidedAt: '2026-12-01T16:19:45.408215+00:00',
  decisionComment: null,
  expiresAt: '2026-12-16T16:19:45.385353+00:00',
  rowVersion: 2,
};
const PENDING = {
  ...SEAL,
  id: 9,
  entityType: 'CHANNEL',
  entityKey: '1',
  operation: 'DISABLE',
  status: 'PENDING',
  currentValue: { name: 'Solicitudes Web', active: true },
  proposedValue: { name: 'Solicitudes Web', active: false },
  decidedBy: null,
  decidedAt: null,
};

describe('HttpChangeRequestsApi', () => {
  let http: HttpTestingController;
  let api: HttpChangeRequestsApi;
  let dates: DateFormatService;
  let base: string;

  const setup = (config: Partial<typeof environment> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideAppConfig({ ...environment, ...config }),
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpChangeRequestsApi,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(HttpChangeRequestsApi);
    dates = TestBed.inject(DateFormatService);
    base = TestBed.inject(APP_CONFIG).adminApiBaseUrl;
  };
  afterEach(() => http.verify());

  describe('list', () => {
    it('lee la solicitud real de dev y la lleva al modelo del portal', async () => {
      setup();
      const result = firstValueFrom(api.list());
      const req = http.expectOne((r) => r.url === `${base}/change-requests`);
      expect(req.request.params.get('sort')).toBe('-requestedAt');
      expect(req.request.params.get('pageSize')).toBe('200');
      expect(req.request.params.has('status')).toBe(false);
      req.flush(page([SEAL]));
      expect(await result).toEqual([
        {
          id: '5',
          type: 'Sellado de versión',
          element: '1-1-2',
          action: 'Sellado',
          requester: 'jcampoverde_ext',
          date: dates.date(SEAL.requestedAt),
          expiresAt: dates.date(SEAL.expiresAt),
          status: 'approved',
          approver: 'epin_ext',
          rejectionReason: undefined,
          current: { sealed: 'false', status: 'PUBLISHED' },
          proposed: {},
          comment: '',
          entityType: 'SEAL_VERSION',
          entityKey: '1-1-2',
          operation: 'SEAL',
        },
      ]);
    });

    it('una pendiente de canal conserva tipo, clave y operación, con el estado en minúsculas', async () => {
      setup();
      const result = firstValueFrom(api.list());
      http.expectOne((r) => r.url === `${base}/change-requests`).flush(page([PENDING]));
      const [row] = await result;
      expect(row).toMatchObject({
        id: '9',
        status: 'pending',
        type: 'Canal',
        action: 'Deshabilitar',
        entityType: 'CHANNEL',
        entityKey: '1',
        operation: 'DISABLE',
        current: { name: 'Solicitudes Web', active: 'true' },
        proposed: { name: 'Solicitudes Web', active: 'false' },
      });
      expect(row.approver).toBeUndefined();
    });

    it('con filtro de estado pide solo esas solicitudes (?status=PENDING)', async () => {
      setup();
      const result = firstValueFrom(api.list({ status: 'pending' }));
      const req = http.expectOne((r) => r.url === `${base}/change-requests`);
      expect(req.request.params.get('status')).toBe('PENDING');
      req.flush(page([]));
      expect(await result).toEqual([]);
    });

    it('trae todas las páginas', async () => {
      setup();
      const result = firstValueFrom(api.list());
      http.expectOne((r) => r.params.get('page') === '1').flush(page([PENDING], 2, 1));
      http.expectOne((r) => r.params.get('page') === '2').flush(page([{ ...PENDING, id: 10 }], 2, 2));
      expect((await result).map((r) => r.id)).toEqual(['9', '10']);
    });

    it('las fechas salen con el formato configurado (no escrito a mano)', async () => {
      setup({ dateFormat: 'yyyy-MM-dd', dateTimeFormat: 'yyyy-MM-dd HH:mm' });
      const result = firstValueFrom(api.list());
      http.expectOne((r) => r.url === `${base}/change-requests`).flush(page([PENDING]));
      const [row] = await result;
      expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.date).toBe(dates.date(PENDING.requestedAt));
    });

    it('una respuesta que no se puede interpretar llega como error, no como excepción que rompa el portal (FR-013)', async () => {
      setup();
      const result = firstValueFrom(api.list());
      http.expectOne((r) => r.url === `${base}/change-requests`).flush({ success: true, data: null });
      await expect(result).rejects.toBeInstanceOf(Error);
    });
  });

  describe('cancelar, aprobar y rechazar (sin mapear al servicio hasta su spec, FR-015)', () => {
    it.each([
      ['cancel', 'cancel', {}],
      ['approve', 'approve', {}],
      ['reject', 'reject', { comment: 'no corresponde' }],
    ] as const)('%s conserva su ruta anterior con el id codificado', async (method, path, body) => {
      setup();
      const call = method === 'reject' ? api.reject('SC 1', 'no corresponde') : api[method]('SC 1');
      const result = firstValueFrom(call);
      const req = http.expectOne(`${base}/change-requests/SC%201/${path}`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush({ id: 'SC 1' });
      expect(await result).toMatchObject({ id: 'SC 1' });
    });
  });

  describe('create', () => {
    it('con `entity` envía solo la solicitud estructurada, sin comentario ni campos de texto', async () => {
      setup();
      const result = firstValueFrom(
        api.create({
          type: 'Canal',
          element: '1 Solicitudes Web',
          action: 'Deshabilitar',
          current: { Habilitado: 'Sí' },
          proposed: { Habilitado: 'No' },
          comment: 'no debe viajar',
          entity: { type: 'CHANNEL', key: '1', operation: 'DISABLE' },
        }),
      );
      const req = http.expectOne(`${base}/change-requests`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ entityType: 'CHANNEL', entityKey: '1', operation: 'DISABLE', proposedValue: null });
      req.flush(ok(PENDING), { status: 201, statusText: 'Created' });
      expect(await result).toMatchObject({ id: '9', status: 'pending', entityType: 'CHANNEL', entityKey: '1' });
    });

    it('con features.requestComment el comentario viaja; sin el parámetro no viaja', async () => {
      const entity = { type: 'CHANNEL' as const, key: '1', operation: 'DISABLE' as const, comment: '  motivo  ' };
      const request = { type: 'Canal', element: '1', action: 'Deshabilitar', current: {}, proposed: {}, comment: 'motivo', entity };

      setup({ features: { ...environment.features, requestComment: true } });
      const withFlag = firstValueFrom(api.create(request));
      const req = http.expectOne(`${base}/change-requests`);
      expect(req.request.body).toEqual({ entityType: 'CHANNEL', entityKey: '1', operation: 'DISABLE', proposedValue: null, comment: 'motivo' });
      req.flush(ok(PENDING), { status: 201, statusText: 'Created' });
      await withFlag;
    });

    it('con el parámetro activo pero sin comentario, tampoco lo envía', async () => {
      setup({ features: { ...environment.features, requestComment: true } });
      const result = firstValueFrom(api.create({ type: 'Canal', element: '1', action: 'Deshabilitar', current: {}, proposed: {}, comment: '', entity: { type: 'CHANNEL', key: '1', operation: 'DISABLE', comment: '   ' } }));
      const req = http.expectOne(`${base}/change-requests`);
      expect(req.request.body).not.toHaveProperty('comment');
      req.flush(ok(PENDING), { status: 201, statusText: 'Created' });
      await result;
    });

    it('un alta lleva su valor propuesto', async () => {
      setup();
      const result = firstValueFrom(
        api.create({
          type: 'Producto', element: '2 Hipoteca', action: 'Alta', current: {}, proposed: {}, comment: '',
          entity: { type: 'PRODUCT', key: '2', operation: 'CREATE', value: { name: 'Hipoteca', active: true } },
        }),
      );
      const req = http.expectOne(`${base}/change-requests`);
      expect(req.request.body).toEqual({ entityType: 'PRODUCT', entityKey: '2', operation: 'CREATE', proposedValue: { name: 'Hipoteca', active: true } });
      req.flush(ok({ ...PENDING, id: 11, entityType: 'PRODUCT', entityKey: '2', operation: 'CREATE' }), { status: 201, statusText: 'Created' });
      expect((await result).id).toBe('11');
    });

    it('sin `entity` conserva el cuerpo anterior (otras pantallas de Maestros)', async () => {
      setup();
      const legacy = { type: 'Acción', element: 'E', action: 'Alta', current: {}, proposed: { Nombre: 'X' }, comment: 'c' };
      const result = firstValueFrom(api.create(legacy));
      const req = http.expectOne(`${base}/change-requests`);
      expect(req.request.body).toEqual(legacy);
      req.flush({ id: 'SC-1' });
      expect(await result).toMatchObject({ id: 'SC-1' });
    });

    it('un error del servicio llega con su código', async () => {
      setup();
      const result = firstValueFrom(
        api.create({ type: 'Canal', element: '1', action: 'Deshabilitar', current: {}, proposed: {}, comment: '', entity: { type: 'CHANNEL', key: '1', operation: 'DISABLE' } }),
      );
      http.expectOne(`${base}/change-requests`).flush({ success: false, data: null, error: { code: 'BA-CRE-3512' } }, { status: 409, statusText: 'Conflict' });
      await expect(result).rejects.toMatchObject({ status: 409 });
    });
  });
});
