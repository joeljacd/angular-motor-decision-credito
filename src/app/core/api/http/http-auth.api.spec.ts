import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Session } from '../../auth/auth.models';
import { CLOCK } from '../../auth/clock';
import { APP_CONFIG, provideAppConfig } from '../../config/app-config';
import { AuthError } from '../auth.api';
import { AUTH_CLIENT_ID, HttpAuthApi } from './http-auth.api';

// Origen: specs/001-login/spec.md (FR-001, FR-003, FR-005, FR-006, FR-007, FR-009) · tasks.md (T011, T014, T015, T018, T022)

const NOW = Date.parse('2026-11-29T10:00:00Z');
const AUTH = '/auth';
const ADMIN = '/credits/decision-engine-admin/api/v1/admin';

/** JWT de prueba (sin firma válida: el portal solo lee el payload). */
function jwt(claims: Record<string, string>): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'RS256' })}.${encode(claims)}.firma`;
}

const SESSION: Session = {
  accessToken: 'a1',
  refreshToken: 'r1',
  expiresAt: new Date(NOW + 60_000).toISOString(),
  userId: 'aperez',
  startedAt: '2026-11-29T09:00:00.000Z',
};

const ME = {
  user: 'aperez',
  displayName: 'Ana Pérez',
  roles: ['request', 'approve', 'motor-decision.config.admin'],
  canRequest: true,
  canApprove: true,
  canAudit: false,
  canAdminSecurity: true,
  rolesSealValid: false,
  rolesSealState: 'BROKEN',
  profile: { code: 'ADMIN', name: 'Administrador' },
  options: ['home', 'flows', 'users', 'cap.security.admin', 'desconocida'],
};

describe('HttpAuthApi', () => {
  let api: HttpAuthApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideAppConfig(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CLOCK, useValue: () => NOW },
        HttpAuthApi,
      ],
    });
    expect(TestBed.inject(APP_CONFIG)).toMatchObject({ authBaseUrl: AUTH, adminApiBaseUrl: ADMIN });
    api = TestBed.inject(HttpAuthApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const form = (body: unknown) => Object.fromEntries(new URLSearchParams(String(body)));

  describe('login (T011)', () => {
    it('pide el token con password grant del cliente público y arma la sesión', async () => {
      const result = firstValueFrom(api.login('aperez', 'Clave 1'));
      const req = http.expectOne(`${AUTH}/token`);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.has('Authorization')).toBe(false);
      expect(form(req.request.body)).toEqual({
        grant_type: 'password',
        client_id: AUTH_CLIENT_ID,
        username: 'aperez',
        password: 'Clave 1',
      });
      const token = jwt({ sub: 'S-1', preferred_username: 'aperez' });
      req.flush({ access_token: token, refresh_token: 'r', expires_in: 900, token_type: 'Bearer' });
      expect(await result).toEqual({
        accessToken: token,
        refreshToken: 'r',
        expiresAt: new Date(NOW + 900_000).toISOString(),
        userId: 'aperez',
        startedAt: new Date(NOW).toISOString(),
      });
    });

    it('sin preferred_username usa sub; un token ilegible deja el usuario vacío', async () => {
      const first = firstValueFrom(api.login('x', 'y'));
      http.expectOne(`${AUTH}/token`).flush({ access_token: jwt({ sub: 'S-9' }), refresh_token: 'r', expires_in: 900 });
      expect((await first).userId).toBe('S-9');
      const second = firstValueFrom(api.login('x', 'y'));
      http.expectOne(`${AUTH}/token`).flush({ access_token: 'no-es-jwt', refresh_token: 'r', expires_in: 900 });
      expect((await second).userId).toBe('');
    });

    it('400 invalid_grant → credenciales incorrectas (FR-003)', async () => {
      const result = firstValueFrom(api.login('aperez', 'mala'));
      http.expectOne(`${AUTH}/token`).flush({ error: 'invalid_grant' }, { status: 400, statusText: 'Bad Request' });
      await expect(result).rejects.toMatchObject({ reason: 'invalid-credentials', status: 400 });
    });

    it.each([
      [401, { error: 'invalid_client' }],
      [400, { error: 'unsupported_grant_type' }],
      [503, null],
    ])('%i → error de servicio o configuración, no de credenciales', async (status, body) => {
      const result = firstValueFrom(api.login('aperez', 'x'));
      http.expectOne(`${AUTH}/token`).flush(body, { status, statusText: 'Error' });
      await expect(result).rejects.toMatchObject({ reason: 'service', status });
    });

    it('sin red → error de servicio', async () => {
      const result = firstValueFrom(api.login('aperez', 'x'));
      http.expectOne(`${AUTH}/token`).error(new ProgressEvent('error'));
      await expect(result).rejects.toMatchObject({ reason: 'service', status: 0 });
    });
  });

  it('refresh usa el refresh token y conserva el inicio de la sesión', async () => {
    const result = firstValueFrom(api.refresh(SESSION));
    const req = http.expectOne(`${AUTH}/token`);
    expect(form(req.request.body)).toEqual({ grant_type: 'refresh_token', client_id: AUTH_CLIENT_ID, refresh_token: 'r1' });
    req.flush({ access_token: jwt({ preferred_username: 'aperez' }), refresh_token: 'r2', expires_in: 900 });
    expect(await result).toMatchObject({ refreshToken: 'r2', startedAt: SESSION.startedAt, userId: 'aperez' });
  });

  it('revoke envía el refresh token según RFC 7009 (T018)', async () => {
    const result = firstValueFrom(api.revoke(SESSION));
    const req = http.expectOne(`${AUTH}/revoke`);
    expect(req.request.method).toBe('POST');
    expect(form(req.request.body)).toEqual({ token: 'r1', token_type_hint: 'refresh_token', client_id: AUTH_CLIENT_ID });
    req.flush({});
    expect(await result).toBeUndefined();
  });

  describe('me (T014, T015)', () => {
    it('desenvuelve la respuesta y mapea capacidades, perfil y opciones conocidas', async () => {
      const result = firstValueFrom(api.me());
      const req = http.expectOne(`${ADMIN}/me`);
      expect(req.request.method).toBe('GET');
      req.flush({ success: true, data: ME, error: null, meta: {} });
      expect(await result).toEqual({
        id: 'aperez',
        name: 'Ana Pérez',
        initials: 'AP',
        jobTitle: '',
        email: '',
        profile: 'Administrador',
        profileActive: true,
        userActive: true,
        opts: ['home', 'flows', 'users', 'cap.security.admin'],
        canRequest: true,
        canApprove: true,
        canAudit: false,
        canAdminSecurity: true,
        roles: ['request', 'approve'],
      });
    });

    it('ignora rolesSealValid (obsoleto): un sello «roto» no quita aprobar (FR-007)', async () => {
      const result = firstValueFrom(api.me());
      http.expectOne(`${ADMIN}/me`).flush({ success: true, data: ME });
      const me = await result;
      expect(me.canApprove).toBe(true);
      expect(me).not.toHaveProperty('rolesSealValid');
    });

    it('sin nombre, perfil ni opciones: usa el usuario y deduce canAdminSecurity de las opciones', async () => {
      const result = firstValueFrom(api.me());
      http.expectOne(`${ADMIN}/me`).flush({
        success: true,
        data: { ...ME, displayName: null, profile: null, options: undefined, canAdminSecurity: undefined },
      });
      expect(await result).toMatchObject({ name: 'aperez', profile: '', profileActive: false, opts: [], canAdminSecurity: false });
    });

    it.each([
      [403, { success: false, data: null, error: { code: 'BA-SEC-NOT-ENROLLED' } }, 'not-enrolled'],
      [403, { code: 'BA-SEC-NOT-ENROLLED' }, 'not-enrolled'],
      [403, { success: false, data: null, error: { code: 'BA-SEC-NO-ACCESS' } }, 'no-access'],
      [403, { success: false, data: null, error: { code: 'BA-CRE-2101' } }, 'no-access'],
      [404, null, 'no-access'],
    ])('%i %o → %s (FR-005)', async (status, body, reason) => {
      const result = firstValueFrom(api.me());
      http.expectOne(`${ADMIN}/me`).flush(body, { status, statusText: 'Error' });
      await expect(result).rejects.toMatchObject({ reason, status });
    });

    it('otros errores (5xx) siguen como error HTTP', async () => {
      const result = firstValueFrom(api.me());
      http.expectOne(`${ADMIN}/me`).flush(null, { status: 500, statusText: 'Error' });
      const err = await result.catch((e: unknown) => e);
      expect(err).not.toBeInstanceOf(AuthError);
      expect(err).toMatchObject({ status: 500 });
    });
  });

  it('demoUsers e impersonate no existen contra el servicio real', async () => {
    expect(await firstValueFrom(api.demoUsers(), { defaultValue: 'vacío' })).toBe('vacío');
    expect(await firstValueFrom(api.impersonate(), { defaultValue: 'vacío' })).toBe('vacío');
  });
});
