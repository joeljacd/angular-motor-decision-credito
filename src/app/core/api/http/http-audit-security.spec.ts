import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG, provideAppConfig } from '../../config/app-config';
import { DateFormatService } from '../../config/date-format.service';
import { errorMessageKey, readApiError } from '../api-error';
import { HttpProfilesApi, HttpSecurityHistoryApi, HttpUsersApi } from './http-audit-security';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-002, FR-008, FR-013, FR-016) · tasks.md (T011, T012, T040, T041)
// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T005)

/** Envoltura del motor (`{ success, data, error, meta }`). */
const ok = <T>(data: T) => ({ success: true, data, error: null, meta: {} });
const fail = (code: string, details: { field: string }[] = []) => ({ success: false, data: null, error: { code, details }, meta: {} });

const USER = {
  username: 'lmora',
  fullName: 'Luis Mora',
  email: 'lmora@banco.test',
  jobTitle: 'Jefe',
  profile: { id: 2, code: 'APROB', name: 'Aprobador' },
  status: 'ACTIVE',
  lastAccess: '2026-11-28T15:30:00Z',
  rowVersion: 3,
};
const PROFILE = {
  id: 2,
  code: 'APROB',
  name: 'Aprobador',
  status: 'ACTIVE',
  options: ['home', 'requests'],
  roles: ['approve'],
  members: ['lmora'],
  updatedAt: '2026-11-14T10:00:00Z',
  rowVersion: 5,
};

describe('adaptadores HTTP de seguridad (admin.openapi.yaml 1.5.0)', () => {
  let http: HttpTestingController;
  let base: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideAppConfig(),
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpUsersApi,
        HttpProfilesApi,
        HttpSecurityHistoryApi,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    base = TestBed.inject(APP_CONFIG).adminApiBaseUrl;
  });
  afterEach(() => http.verify());

  describe('usuarios', () => {
    it('lista: desenvuelve y mapea nombre, perfil (id), estado en minúsculas y último acceso', async () => {
      const list = firstValueFrom(TestBed.inject(HttpUsersApi).list());
      const req = http.expectOne(`${base}/security/users`);
      expect(req.request.method).toBe('GET');
      req.flush(ok([USER, { ...USER, username: 'nuevo', fullName: null, email: null, jobTitle: null, profile: null, status: 'PENDING', lastAccess: null }]));
      const [lmora, nuevo] = await list;
      expect(lmora).toEqual({
        id: 'lmora',
        username: 'lmora',
        name: 'Luis Mora',
        email: 'lmora@banco.test',
        jobTitle: 'Jefe',
        profile: 2,
        status: 'active',
        lastAccess: TestBed.inject(DateFormatService).dateTime(USER.lastAccess),
        rowVersion: 3,
      });
      // Sin nombre todavía (no ingresó): se muestra el usuario de red.
      expect(nuevo).toMatchObject({ name: 'nuevo', email: '', jobTitle: '', profile: null, status: 'pending', lastAccess: null });
    });

    it('pre-alta: envía usuario y correo (sin directorio)', async () => {
      const created = firstValueFrom(TestBed.inject(HttpUsersApi).create('amolina', 'amolina@banco.test'));
      const req = http.expectOne(`${base}/security/users`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ username: 'amolina', email: 'amolina@banco.test' });
      req.flush(ok({ ...USER, username: 'amolina', fullName: null, profile: null, status: 'PENDING', lastAccess: null }));
      expect(await created).toMatchObject({ username: 'amolina', name: 'amolina', status: 'pending' });
    });

    it('editar: estado en mayúsculas o solo el cargo, con rowVersion', async () => {
      const api = TestBed.inject(HttpUsersApi);
      const saved = firstValueFrom(api.update('l mora', { status: 'inactive', rowVersion: 3 }));
      const req = http.expectOne(`${base}/security/users/l%20mora`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ status: 'INACTIVE', rowVersion: 3 });
      req.flush(ok({ ...USER, status: 'INACTIVE' }));
      expect((await saved).status).toBe('inactive');

      void firstValueFrom(api.update('lmora', { jobTitle: 'Gerente', rowVersion: 4 }));
      const title = http.expectOne(`${base}/security/users/lmora`);
      expect(title.request.body).toEqual({ jobTitle: 'Gerente', rowVersion: 4 });
      title.flush(ok(USER));
    });
  });

  describe('perfiles', () => {
    const draft = { code: 'P', name: 'N', description: 'sin guardar', options: ['home' as const], roles: ['approve' as const], members: ['a'] };

    it('lista: desenvuelve, sin descripción del backend y con fecha dd/MM/yyyy', async () => {
      const list = firstValueFrom(TestBed.inject(HttpProfilesApi).list());
      http.expectOne(`${base}/security/profiles`).flush(ok([PROFILE]));
      expect((await list)[0]).toEqual({
        ...PROFILE,
        description: '',
        status: 'active',
        updatedAt: TestBed.inject(DateFormatService).date(PROFILE.updatedAt),
      });
    });

    it('crear y editar mandan SecurityProfileInput (sin descripción) y mapean moved/removed', async () => {
      const api = TestBed.inject(HttpProfilesApi);
      const created = firstValueFrom(api.create(draft));
      const post = http.expectOne(`${base}/security/profiles`);
      expect(post.request.method).toBe('POST');
      expect(post.request.body).toEqual({ code: 'P', name: 'N', options: ['home'], roles: ['approve'], members: ['a'] });
      post.flush(ok({ profile: PROFILE, moved: [], removed: [] }));
      expect((await created).profile.status).toBe('active');

      const updated = firstValueFrom(api.update(2, draft, 5));
      const put = http.expectOne(`${base}/security/profiles/2`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toEqual({ code: 'P', name: 'N', options: ['home'], roles: ['approve'], members: ['a'], rowVersion: 5 });
      put.flush(
        ok({
          profile: { ...PROFILE, status: 'INACTIVE' },
          moved: [
            { userName: 'a', fromProfile: { id: 1, code: 'ADMIN' } },
            { userName: 'b', fromProfile: null },
          ],
          removed: ['c'],
        }),
      );
      expect(await updated).toMatchObject({ moved: [{ username: 'a', fromProfile: 1 }], removed: ['c'] });
    });

    it('estado en mayúsculas con rowVersion', async () => {
      const status = firstValueFrom(TestBed.inject(HttpProfilesApi).setStatus(2, 'inactive', 6));
      const patch = http.expectOne(`${base}/security/profiles/2`);
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.body).toEqual({ status: 'INACTIVE', rowVersion: 6 });
      patch.flush(ok({ ...PROFILE, status: 'INACTIVE' }));
      expect((await status).status).toBe('inactive');
    });
  });

  it('historial: pageSize (no size), solo filtros con valor, y action/label/at mapeados', async () => {
    const page = firstValueFrom(
      TestBed.inject(HttpSecurityHistoryApi).history({ entity: 'user', key: '', from: '2026-11-01', page: 2, size: 10 }),
    );
    const req = http.expectOne((r) => r.url === `${base}/security/history`);
    expect(req.request.params.keys().sort()).toEqual(['entity', 'from', 'page', 'pageSize']);
    expect(req.request.params.get('pageSize')).toBe('10');
    const item = { id: 'h1', at: '2026-11-28T15:30:00Z', by: 'mfcevallos', entity: 'user', key: 'lmora', label: 'Luis Mora', before: null, after: { status: 'INACTIVE' } };
    req.flush(
      ok({
        items: [
          { ...item, action: 'STATUS' },
          { ...item, id: 'h2', action: 'ASSIGN_PROFILE' },
          { ...item, id: 'h3', action: 'CREATE' },
          { ...item, id: 'h4', action: 'NUEVA_ACCION' },
        ],
        total: 4,
      }),
    );
    const result = await page;
    expect(result.total).toBe(4);
    expect(result.items.map((c) => c.type)).toEqual(['status', 'members', 'created', 'data']);
    expect(result.items[0]).toMatchObject({ id: 'h1', label: 'Luis Mora', at: TestBed.inject(DateFormatService).dateTime(item.at), key: 'lmora' });
  });

  describe('errores (T041)', () => {
    it('lee código y campos de la envoltura del motor', async () => {
      const result = firstValueFrom(TestBed.inject(HttpProfilesApi).create({ code: 'P', name: 'N', description: '', options: [], roles: [], members: [] })).catch(
        (e: unknown) => e,
      );
      http.expectOne(`${base}/security/profiles`).flush(fail('BA-SEC-DUPLICATE', [{ field: 'code' }]), { status: 422, statusText: 'Unprocessable' });
      const info = readApiError(await result);
      expect(info).toEqual({ status: 422, code: 'BA-SEC-DUPLICATE', fields: ['code'], policies: [] });
      expect(errorMessageKey(info)).toBe('sec.error.BA-SEC-DUPLICATE');
    });

    it('también un cuerpo plano y el error del simulador', () => {
      expect(readApiError({ status: 422, code: 'BA-SEC-SELF' })).toEqual({ status: 422, code: 'BA-SEC-SELF', fields: [], policies: [] });
      expect(readApiError('x')).toEqual({ status: 0, code: null, fields: [], policies: [] });
    });

    it.each([
      [{ status: 409, code: 'BA-SEC-ALREADY-ENROLLED', fields: [], policies: [] }, 'sec.error.BA-SEC-ALREADY-ENROLLED'],
      [{ status: 409, code: 'BA-CRE-3511', fields: [], policies: [] }, 'sec.error.conflict'],
      [{ status: 409, code: null, fields: [], policies: [] }, 'sec.error.conflict'],
      [{ status: 422, code: 'BA-SEC-UNKNOWN-OPTION', fields: [], policies: [] }, 'sec.error.BA-SEC-UNKNOWN-OPTION'],
      [{ status: 422, code: 'BA-SEC-UNKNOWN-ROLE', fields: [], policies: [] }, 'sec.error.BA-SEC-UNKNOWN-ROLE'],
      [{ status: 422, code: 'BA-CRE-1201', fields: ['email'], policies: [] }, 'sec.error.validation'],
      [{ status: 503, code: 'BA-CRE-5002', fields: [], policies: [] }, 'sec.error.keyUnavailable'],
      [{ status: 503, code: null, fields: [], policies: [] }, 'sec.error.keyUnavailable'],
      [{ status: 500, code: 'OTRO', fields: [], policies: [] }, 'sec.error.generic'],
    ])('%o → %s', (info, key) => {
      expect(errorMessageKey(info)).toBe(key);
    });

    it('el genérico se puede reemplazar', () => {
      expect(errorMessageKey({ status: 500, code: null, fields: [], policies: [] }, 'sec.loadError')).toBe('sec.loadError');
    });
  });
});
