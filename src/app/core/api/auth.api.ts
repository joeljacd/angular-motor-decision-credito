import { Observable } from 'rxjs';
import { MeInfo, Session } from '../auth/auth.models';

// Origen: specs/001-login/spec.md (FR-001, FR-003, FR-005, FR-008, FR-009) · tasks.md (T011, T014, T016, T018, T022)

/** Por qué no se pudo abrir la sesión; cada motivo tiene su propio mensaje en el login (FR-003). */
export type AuthFailure = 'invalid-credentials' | 'no-access' | 'not-enrolled' | 'service';

/** Error de autenticación ya clasificado: la pantalla no interpreta códigos HTTP. */
export class AuthError extends Error {
  constructor(readonly reason: AuthFailure, readonly status = 0) {
    super(reason);
  }
}

/** Motivo de un error cualquiera: `AuthError` conserva el suyo; el resto es error de servicio, red o configuración. */
export function authFailureOf(err: unknown): AuthFailure {
  return err instanceof AuthError ? err.reason : 'service';
}

/**
 * Contrato de autenticación. Implementaciones: `MockAuthApi` (datos simulados) y `HttpAuthApi` (servicio de identidad + `/admin/me`).
 * Se elige en `api.providers.ts` según `environment.useMocks`.
 */
export abstract class AuthApi {
  /** `POST {authBaseUrl}/token` (`grant_type=password`). Falla con `AuthError` `invalid-credentials` o `service`. */
  abstract login(username: string, password: string): Observable<Session>;
  /** `POST {authBaseUrl}/token` (`grant_type=refresh_token`): sesión con tokens nuevos. */
  abstract refresh(session: Session): Observable<Session>;
  /** `POST {authBaseUrl}/revoke`: revoca el refresh token (RFC 7009). */
  abstract revoke(session: Session): Observable<void>;
  /** `GET {adminApiBaseUrl}/me`: identidad y capacidades. Falla con `AuthError` `no-access` o `not-enrolled`. */
  abstract me(session: Session): Observable<MeInfo>;
  /** Solo demo: lista de usuarios de ejemplo con sus capacidades. */
  abstract demoUsers(): Observable<MeInfo[]>;
  /** Solo demo: "ver el portal como…". */
  abstract impersonate(userId: string): Observable<Session>;
}
