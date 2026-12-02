import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom, Observable, of, Subject } from 'rxjs';
import { AuthApi, AuthError } from '../api/auth.api';
import { MeInfo, Session } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { CLOCK } from '../auth/clock';
import { provideAppConfig } from '../config/app-config';
import { ErrorFeedbackService } from './error-feedback.service';
import { authInterceptor, errorInterceptor } from './http.interceptors';

// Origen: specs/001-login/spec.md (FR-005, FR-008, FR-015, SC-002) · tasks.md (T016, T017, T023)
// Origen: specs/002-modulo-seguridad/spec.md (FR-008) · tasks.md (T041)
// Origen: specs/003-canales-productos/spec.md (FR-012) · tasks.md (T013)

const ADMIN = '/credits/decision-engine-admin/api/v1/admin';
const START = Date.parse('2026-11-29T10:00:00Z');

const session = (token: string, expiresAt = START + 15 * 60_000): Session => ({
  accessToken: token,
  refreshToken: `r-${token}`,
  expiresAt: new Date(expiresAt).toISOString(),
  userId: 'aperez',
  startedAt: new Date(START).toISOString(),
});

/** Identidad simulada solo para el interceptor: la renovación la controla cada prueba. */
class FakeAuthApi extends AuthApi {
  refreshReply = new Subject<Session>();
  refreshCalls = 0;
  login(): Observable<Session> {
    return of(session('t1'));
  }
  refresh(): Observable<Session> {
    this.refreshCalls++;
    return this.refreshReply;
  }
  revoke(): Observable<void> {
    return of(undefined);
  }
  me(): Observable<MeInfo> {
    return of({ id: 'aperez', name: 'Ana', opts: ['home'] } as MeInfo);
  }
  demoUsers(): Observable<MeInfo[]> {
    return of([]);
  }
  impersonate(): Observable<Session> {
    return of(session('t1'));
  }
}

describe('interceptores HTTP', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  let api: FakeAuthApi;
  let feedback: ErrorFeedbackService;
  let now: number;

  beforeEach(async () => {
    now = START;
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideAppConfig(),
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthApi, useClass: FakeAuthApi },
        { provide: CLOCK, useValue: () => now },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    api = TestBed.inject(AuthApi) as FakeAuthApi;
    feedback = TestBed.inject(ErrorFeedbackService);
    vi.spyOn(feedback, 'unauthorized').mockImplementation(() => undefined);
    vi.spyOn(feedback, 'forbidden').mockResolvedValue(undefined);
    vi.spyOn(feedback, 'conflict').mockResolvedValue(undefined);
    vi.spyOn(feedback, 'keyUnavailable').mockImplementation(() => undefined);
    await firstValueFrom(auth.login('aperez', 'x'));
  });
  afterEach(() => backend.verify());

  const bearer = (url: string) => backend.expectOne(url).request.headers.get('Authorization');

  describe('Bearer (T023)', () => {
    it('solo hacia la administración, nunca hacia el servicio de identidad ni a terceros', () => {
      http.get(`${ADMIN}/pending`).subscribe();
      http.post('/auth/token', {}).subscribe();
      http.get('https://terceros.test/x').subscribe();
      const admin = backend.expectOne(`${ADMIN}/pending`);
      expect(admin.request.headers.get('Authorization')).toBe('Bearer t1');
      expect(backend.expectOne('/auth/token').request.headers.has('Authorization')).toBe(false);
      expect(backend.expectOne('https://terceros.test/x').request.headers.has('Authorization')).toBe(false);
      backend.match(() => true).forEach((r) => r.flush({}));
      admin.flush({});
    });

    it('sin sesión no envía token', () => {
      auth.logout();
      http.get(`${ADMIN}/pending`).subscribe();
      expect(bearer(`${ADMIN}/pending`)).toBeNull();
    });
  });

  describe('401 → una sola renovación compartida → reintento (T016, SC-002)', () => {
    it('N llamadas simultáneas con el token vencido en el servidor: una renovación y todas terminan bien', async () => {
      const N = 5;
      const results = Promise.all(Array.from({ length: N }, (_, i) => firstValueFrom(http.get<{ i: number }>(`${ADMIN}/item/${i}`))));
      for (let i = 0; i < N; i++) {
        const req = backend.expectOne(`${ADMIN}/item/${i}`);
        expect(req.request.headers.get('Authorization')).toBe('Bearer t1');
        req.flush(null, { status: 401, statusText: 'Unauthorized' });
      }
      expect(api.refreshCalls).toBe(1);
      api.refreshReply.next(session('t2'));
      api.refreshReply.complete();
      for (let i = 0; i < N; i++) {
        const retry = backend.expectOne(`${ADMIN}/item/${i}`);
        expect(retry.request.headers.get('Authorization')).toBe('Bearer t2');
        retry.flush({ i });
      }
      expect((await results).map((r) => r.i)).toEqual([0, 1, 2, 3, 4]);
      expect(api.refreshCalls).toBe(1);
      expect(feedback.unauthorized).not.toHaveBeenCalled();
    });

    it('un 401 que llega cuando otra llamada ya renovó solo reintenta, sin otra renovación', async () => {
      const first = firstValueFrom(http.get(`${ADMIN}/a`));
      const late = firstValueFrom(http.get(`${ADMIN}/b`));
      backend.expectOne(`${ADMIN}/a`).flush(null, { status: 401, statusText: 'Unauthorized' });
      api.refreshReply.next(session('t2'));
      api.refreshReply.complete();
      backend.expectOne(`${ADMIN}/a`).flush('ok-a');
      backend.expectOne(`${ADMIN}/b`).flush(null, { status: 401, statusText: 'Unauthorized' });
      const retry = backend.expectOne(`${ADMIN}/b`);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer t2');
      retry.flush('ok-b');
      expect([await first, await late]).toEqual(['ok-a', 'ok-b']);
      expect(api.refreshCalls).toBe(1);
    });

    it('si la renovación falla, el 401 sigue y se cierra la sesión', async () => {
      const result = firstValueFrom(http.get(`${ADMIN}/a`));
      backend.expectOne(`${ADMIN}/a`).flush(null, { status: 401, statusText: 'Unauthorized' });
      api.refreshReply.error(new AuthError('invalid-credentials', 400));
      await expect(result).rejects.toMatchObject({ status: 401 });
      expect(feedback.unauthorized).toHaveBeenCalledTimes(1);
    });

    it('un 401 del reintento no vuelve a renovar (sin bucles)', async () => {
      const result = firstValueFrom(http.get(`${ADMIN}/a`));
      backend.expectOne(`${ADMIN}/a`).flush(null, { status: 401, statusText: 'Unauthorized' });
      api.refreshReply.next(session('t2'));
      api.refreshReply.complete();
      backend.expectOne(`${ADMIN}/a`).flush(null, { status: 401, statusText: 'Unauthorized' });
      await expect(result).rejects.toMatchObject({ status: 401 });
      expect(api.refreshCalls).toBe(1);
      expect(feedback.unauthorized).toHaveBeenCalledTimes(1);
    });

    it('otros errores no renuevan', async () => {
      const result = firstValueFrom(http.get(`${ADMIN}/a`));
      backend.expectOne(`${ADMIN}/a`).flush(null, { status: 500, statusText: 'Error' });
      await expect(result).rejects.toMatchObject({ status: 500 });
      expect(api.refreshCalls).toBe(0);
    });
  });

  describe('renovación preventiva (T017)', () => {
    it('a menos de un minuto del vencimiento renueva antes de enviar', async () => {
      now = START + 14 * 60_000 + 30_000;
      const result = firstValueFrom(http.get(`${ADMIN}/a`));
      backend.expectNone(`${ADMIN}/a`);
      expect(api.refreshCalls).toBe(1);
      api.refreshReply.next(session('t2', now + 15 * 60_000));
      api.refreshReply.complete();
      const req = backend.expectOne(`${ADMIN}/a`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer t2');
      req.flush('ok');
      expect(await result).toBe('ok');
    });

    it('si la renovación preventiva falla, igual envía con el token actual', () => {
      now = START + 15 * 60_000;
      http.get(`${ADMIN}/a`).subscribe({ error: () => undefined });
      api.refreshReply.error(new AuthError('service'));
      expect(bearer(`${ADMIN}/a`)).toBe('Bearer t1');
    });
  });

  describe('errorInterceptor', () => {
    it.each([
      [403, 'forbidden'],
      [409, 'conflict'],
      [503, 'keyUnavailable'],
    ] as const)('%i → %s', async (status, method) => {
      const result = firstValueFrom(http.get(`${ADMIN}/a`));
      backend.expectOne(`${ADMIN}/a`).flush(null, { status, statusText: 'Error' });
      await expect(result).rejects.toMatchObject({ status });
      expect(feedback[method]).toHaveBeenCalledTimes(1);
    });

    it('el 409 de «ya tiene alta» no abre el diálogo de conflicto (lo muestra el alta, spec 002 T041)', async () => {
      const result = firstValueFrom(http.post(`${ADMIN}/security/users`, {}));
      backend
        .expectOne(`${ADMIN}/security/users`)
        .flush({ success: false, data: null, error: { code: 'BA-SEC-ALREADY-ENROLLED' } }, { status: 409, statusText: 'Conflict' });
      await expect(result).rejects.toMatchObject({ status: 409 });
      expect(feedback.conflict).not.toHaveBeenCalled();
    });

    it('el 409 de «ya hay una solicitud pendiente» (BA-CRE-3512) no abre el diálogo de conflicto (lo muestra quien pidió el cambio, spec 003 T013)', async () => {
      const result = firstValueFrom(http.post(`${ADMIN}/change-requests`, {}));
      backend
        .expectOne(`${ADMIN}/change-requests`)
        .flush({ success: false, data: null, error: { code: 'BA-CRE-3512' } }, { status: 409, statusText: 'Conflict' });
      await expect(result).rejects.toMatchObject({ status: 409 });
      expect(feedback.conflict).not.toHaveBeenCalled();
    });

    it('el 409 de «el elemento cambió» (BA-CRE-3511) sí abre el diálogo de conflicto', async () => {
      const result = firstValueFrom(http.post(`${ADMIN}/change-requests`, {}));
      backend
        .expectOne(`${ADMIN}/change-requests`)
        .flush({ success: false, data: null, error: { code: 'BA-CRE-3511' } }, { status: 409, statusText: 'Conflict' });
      await expect(result).rejects.toMatchObject({ status: 409 });
      expect(feedback.conflict).toHaveBeenCalledTimes(1);
    });

    it('no reacciona a /admin/me ni al servicio de identidad: esos errores los muestra el login (FR-005)', async () => {
      const me = firstValueFrom(http.get(`${ADMIN}/me`));
      const token = firstValueFrom(http.post('/auth/token', {}));
      backend.expectOne(`${ADMIN}/me`).flush(null, { status: 403, statusText: 'Forbidden' });
      backend.expectOne('/auth/token').flush(null, { status: 401, statusText: 'Unauthorized' });
      await expect(me).rejects.toMatchObject({ status: 403 });
      await expect(token).rejects.toMatchObject({ status: 401 });
      expect(feedback.forbidden).not.toHaveBeenCalled();
      expect(feedback.unauthorized).not.toHaveBeenCalled();
    });
  });
});
