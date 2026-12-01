import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NAV_ITEMS } from '../../layout/nav/nav.config';
import { AuthApi } from '../api/auth.api';
import { HttpAuthApi } from '../api/http/http-auth.api';
import { provideAppConfig } from '../config/app-config';
import { ErrorFeedbackService } from '../http/error-feedback.service';
import { authInterceptor, errorInterceptor } from '../http/http.interceptors';
import { MeInfo } from './auth.models';
import { permissionGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { CLOCK } from './clock';
import { ScreenKey } from './permissions';

// Origen: specs/001-login/spec.md (FR-001, FR-003, FR-005, FR-006, FR-008, SC-001, SC-002, SC-003, SC-005) · tasks.md (T021)

/**
 * De extremo a extremo con el adaptador real (`HttpAuthApi`), los interceptores y `HttpTestingController` en lugar del
 * servicio de identidad y de `/admin/me`.
 */

const ADMIN = '/credits/decision-engine-admin/api/v1/admin';
const NOW = Date.parse('2026-11-29T10:00:00Z');
const PASSWORD = 'Clave-Ultra-Secreta-123';

function jwt(user: string): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode({ sub: `S-${user}`, preferred_username: user })}.firma`;
}

interface Example {
  user: string;
  roles: string[];
  options: ScreenKey[];
}

/** Los cuatro perfiles de ejemplo de SC-003 (el «sin roles» lo rechaza `/admin/me`). */
const SOLICITANTE: Example = { user: 'solicitante', roles: ['request'], options: ['home', 'flows', 'requests'] };
const APROBADOR: Example = { user: 'aprobador', roles: ['approve'], options: ['home', 'requests'] };
const AUDITOR: Example = { user: 'auditor', roles: ['audit'], options: ['history', 'integrity'] };

describe('sesión de extremo a extremo (T021)', () => {
  let auth: AuthService;
  let backend: HttpTestingController;
  let feedback: ErrorFeedbackService;
  let logged: string[];

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    logged = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
    }
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideAppConfig(),
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthApi, useClass: HttpAuthApi },
        { provide: CLOCK, useValue: () => NOW },
      ],
    });
    auth = TestBed.inject(AuthService);
    backend = TestBed.inject(HttpTestingController);
    feedback = TestBed.inject(ErrorFeedbackService);
  });
  afterEach(() => {
    backend.verify();
    vi.restoreAllMocks();
  });

  /** Login completo: token del servicio de identidad y `/admin/me` con la respuesta dada. */
  async function loginAs(example: Example): Promise<MeInfo> {
    const result = firstValueFrom(auth.login(example.user, PASSWORD));
    backend.expectOne('/auth/token').flush({ access_token: jwt(example.user), refresh_token: `r-${example.user}`, expires_in: 900 });
    const me = backend.expectOne(`${ADMIN}/me`);
    expect(me.request.headers.get('Authorization')).toBe(`Bearer ${jwt(example.user)}`);
    me.flush({
      success: true,
      data: {
        user: example.user,
        displayName: example.user,
        roles: example.roles,
        canRequest: example.roles.includes('request'),
        canApprove: example.roles.includes('approve'),
        canAudit: example.roles.includes('audit'),
        canAdminSecurity: false,
        profile: { code: example.user.toUpperCase(), name: example.user },
        options: example.options,
      },
    });
    return result;
  }

  /** Lo que la persona puede ver: entradas del menú y rutas que deja pasar `permissionGuard`. */
  function visibleScreens(): { menu: ScreenKey[]; routes: ScreenKey[] } {
    const menu = NAV_ITEMS.filter((i) => auth.can(i.key)).map((i) => i.key);
    const routes = NAV_ITEMS.filter((i) => {
      const route = { data: { option: i.key } } as unknown as ActivatedRouteSnapshot;
      const result = TestBed.runInInjectionContext(() => permissionGuard(route, {} as RouterStateSnapshot));
      return !(result instanceof UrlTree);
    }).map((i) => i.key);
    return { menu, routes };
  }

  describe('SC-003: cada perfil ve exactamente lo que su capacidad permite', () => {
    it.each([
      ['solicitante', SOLICITANTE, { canRequest: true, canApprove: false, canAudit: false }],
      ['aprobador', APROBADOR, { canRequest: false, canApprove: true, canAudit: false }],
      ['auditor', AUDITOR, { canRequest: false, canApprove: false, canAudit: true }],
    ])('%s', async (_name, example, capabilities) => {
      const me = await loginAs(example);
      expect(me).toMatchObject(capabilities);
      expect(visibleScreens()).toEqual({ menu: example.options, routes: example.options });
      expect(auth.firstAllowedScreen()).toBe(example.options[0]);
    });

    it('sin roles: /admin/me responde 403, no hay sesión ni pantallas', async () => {
      const result = firstValueFrom(auth.login('sinroles', PASSWORD));
      backend.expectOne('/auth/token').flush({ access_token: jwt('sinroles'), refresh_token: 'r', expires_in: 900 });
      backend
        .expectOne(`${ADMIN}/me`)
        .flush({ success: false, data: null, error: { code: 'BA-CRE-2101' } }, { status: 403, statusText: 'Forbidden' });
      backend.expectOne('/auth/revoke').flush({});
      await expect(result).rejects.toMatchObject({ reason: 'no-access' });
      expect(auth.isAuthenticated()).toBe(false);
      expect(visibleScreens()).toEqual({ menu: [], routes: [] });
      expect(feedback).toBeDefined();
    });
  });

  describe('SC-001: credenciales y fallos del servicio', () => {
    it('credenciales incorrectas: mensaje de «incorrectas» y cero tokens guardados', async () => {
      const result = firstValueFrom(auth.login('aperez', PASSWORD));
      backend.expectOne('/auth/token').flush({ error: 'invalid_grant' }, { status: 400, statusText: 'Bad Request' });
      await expect(result).rejects.toMatchObject({ reason: 'invalid-credentials' });
      expect(sessionStorage.length).toBe(0);
      expect(localStorage.length).toBe(0);
    });

    it.each([
      ['servicio caído', (r: TestRequest) => r.flush(null, { status: 503, statusText: 'Error' })],
      ['cliente mal configurado', (r: TestRequest) => r.flush({ error: 'invalid_client' }, { status: 401, statusText: 'Unauthorized' })],
    ])('%s: mensaje distinto y sin sesión', async (_name, reply) => {
      const result = firstValueFrom(auth.login('aperez', PASSWORD));
      reply(backend.expectOne('/auth/token'));
      await expect(result).rejects.toMatchObject({ reason: 'service' });
      expect(sessionStorage.length).toBe(0);
    });

    it('sin red: mensaje distinto y sin sesión', async () => {
      const result = firstValueFrom(auth.login('aperez', PASSWORD));
      backend.expectOne('/auth/token').error(new ProgressEvent('error'));
      await expect(result).rejects.toMatchObject({ reason: 'service' });
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('SC-002: con el token vencido, N llamadas hacen una sola renovación y terminan bien', async () => {
    await loginAs(SOLICITANTE);
    const http = TestBed.inject(HttpClient);
    const calls = Promise.all([1, 2, 3].map((i) => firstValueFrom(http.get(`${ADMIN}/pending`, { params: { i } }))));
    backend.match((r) => r.url === `${ADMIN}/pending`).forEach((r) => r.flush(null, { status: 401, statusText: 'Unauthorized' }));
    const renewals = backend.match('/auth/token');
    expect(renewals.length).toBe(1);
    renewals[0].flush({ access_token: 'nuevo', refresh_token: 'r2', expires_in: 900 });
    const retries = backend.match((r) => r.url === `${ADMIN}/pending`);
    expect(retries.map((r) => r.request.headers.get('Authorization'))).toEqual(['Bearer nuevo', 'Bearer nuevo', 'Bearer nuevo']);
    retries.forEach((r, i) => r.flush({ ok: i }));
    expect(await calls).toEqual([{ ok: 0 }, { ok: 1 }, { ok: 2 }]);
  });

  it('SC-005: ni la contraseña ni los tokens aparecen en la consola, la URL ni localStorage', async () => {
    await loginAs(APROBADOR);
    const session = auth.session()!;
    auth.logout();
    backend.expectOne('/auth/revoke').flush({});
    const router = TestBed.inject(Router);
    const secrets = [PASSWORD, session.accessToken, session.refreshToken];
    for (const secret of secrets) {
      expect(logged.join('\n')).not.toContain(secret);
      expect(router.url).not.toContain(secret);
      for (let i = 0; i < localStorage.length; i++) expect(localStorage.getItem(localStorage.key(i)!)).not.toContain(secret);
    }
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
