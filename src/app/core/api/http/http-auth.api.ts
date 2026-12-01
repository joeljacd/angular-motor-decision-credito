import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, map, Observable, throwError } from 'rxjs';
import { EngineRole, ENGINE_ROLES, MeInfo, Session } from '../../auth/auth.models';
import { CLOCK } from '../../auth/clock';
import { initials } from '../../auth/me';
import { ALL_OPTIONS, OptionKey } from '../../auth/permissions';
import { APP_CONFIG } from '../../config/app-config';
import { AuthApi, AuthError } from '../auth.api';

// Origen: specs/001-login/spec.md (FR-001, FR-003, FR-005, FR-006, FR-007, FR-009) · tasks.md (T011, T014, T015, T018, T022)

/** Cliente público del portal en el servicio de identidad (sin secreto). */
export const AUTH_CLIENT_ID = 'credits-decision-engine-frontend';

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  /** Segundos. */
  expires_in: number;
}

interface Envelope<T> {
  success: boolean;
  data: T;
}

/** `AdminMe` de `admin.openapi.yaml` 1.5.0. `rolesSealValid`/`rolesSealState` existen pero son obsoletos: no se leen (FR-007). */
interface AdminMe {
  user: string;
  displayName: string | null;
  roles: string[];
  canRequest: boolean;
  canApprove: boolean;
  canAudit: boolean;
  canAdminSecurity?: boolean;
  profile: { code: string; name: string } | null;
  options?: string[];
}

/** Servicio de identidad de la plataforma (`{authBaseUrl}`) y `GET {adminApiBaseUrl}/me`. */
@Injectable()
export class HttpAuthApi implements AuthApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly clock = inject(CLOCK);

  login(username: string, password: string): Observable<Session> {
    const body = new HttpParams()
      .set('grant_type', 'password')
      .set('client_id', AUTH_CLIENT_ID)
      .set('username', username)
      .set('password', password);
    return this.token(body, new Date(this.clock()).toISOString());
  }

  refresh(session: Session): Observable<Session> {
    const body = new HttpParams()
      .set('grant_type', 'refresh_token')
      .set('client_id', AUTH_CLIENT_ID)
      .set('refresh_token', session.refreshToken);
    return this.token(body, session.startedAt);
  }

  revoke(session: Session): Observable<void> {
    const body = new HttpParams()
      .set('token', session.refreshToken)
      .set('token_type_hint', 'refresh_token')
      .set('client_id', AUTH_CLIENT_ID);
    return this.http.post(`${this.config.authBaseUrl}/revoke`, body).pipe(map(() => undefined));
  }

  me(): Observable<MeInfo> {
    return this.http.get<Envelope<AdminMe>>(`${this.config.adminApiBaseUrl}/me`).pipe(
      map((envelope) => toMeInfo(envelope.data)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && (err.status === 403 || err.status === 404)) {
          const reason = errorCode(err) === 'BA-SEC-NOT-ENROLLED' ? 'not-enrolled' : 'no-access';
          return throwError(() => new AuthError(reason, err.status));
        }
        return throwError(() => err);
      }),
    );
  }

  demoUsers(): Observable<MeInfo[]> {
    return EMPTY; // solo existe con mocks
  }

  impersonate(): Observable<Session> {
    return EMPTY; // solo existe con mocks
  }

  private token(body: HttpParams, startedAt: string): Observable<Session> {
    return this.http.post<TokenResponse>(`${this.config.authBaseUrl}/token`, body).pipe(
      map((res) => ({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        expiresAt: new Date(this.clock() + res.expires_in * 1000).toISOString(),
        userId: userIdOf(res.access_token),
        startedAt,
      })),
      catchError((err: unknown) => {
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        // 400 invalid_grant = usuario o contraseña incorrectos (o refresh token vencido). 401 invalid_client, 5xx o red = servicio.
        const invalidGrant = status === 400 && (err as HttpErrorResponse).error?.error === 'invalid_grant';
        return throwError(() => new AuthError(invalidGrant ? 'invalid-credentials' : 'service', status));
      }),
    );
  }
}

function toMeInfo(d: AdminMe): MeInfo {
  const name = d.displayName?.trim() || d.user;
  const opts = (d.options ?? []).filter((o): o is OptionKey => (ALL_OPTIONS as readonly string[]).includes(o));
  return {
    id: d.user,
    name,
    initials: initials(name),
    jobTitle: '',
    email: '',
    profile: d.profile?.name ?? '',
    profileActive: d.profile !== null,
    userActive: true,
    opts,
    canRequest: d.canRequest,
    canApprove: d.canApprove,
    canAudit: d.canAudit,
    canAdminSecurity: d.canAdminSecurity ?? opts.includes('cap.security.admin'),
    roles: d.roles.filter((r): r is EngineRole => (ENGINE_ROLES as readonly string[]).includes(r)),
  };
}

/** Código `BA-…` del cuerpo de error: envoltura del motor (`error.code`) o cuerpo plano (`code`). */
function errorCode(err: HttpErrorResponse): string | null {
  const body = err.error as { error?: { code?: string } | null; code?: string } | null;
  return body?.error?.code ?? body?.code ?? null;
}

/** Usuario de red del token (`preferred_username`, o `sub`). Solo se lee el payload; la firma la valida el backend. */
function userIdOf(accessToken: string): string {
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))) as { preferred_username?: string; sub?: string };
    return claims.preferred_username ?? claims.sub ?? '';
  } catch {
    return '';
  }
}
