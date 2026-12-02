import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import { ALREADY_ENROLLED, PENDING_REQUEST, readApiError } from '../api/api-error';
import { AuthService } from '../auth/auth.service';
import { APP_CONFIG } from '../config/app-config';
import { ErrorFeedbackService } from './error-feedback.service';

// Origen: specs/001-login/spec.md (FR-005, FR-008, FR-015) · tasks.md (T016, T017, T023)
// Origen: specs/002-modulo-seguridad/spec.md (FR-008) · tasks.md (T041)
// Origen: specs/003-canales-productos/spec.md (FR-012) · tasks.md (T013)

/**
 * Token Bearer solo hacia la administración (`adminApiBaseUrl`), nunca hacia el servicio de identidad ni a terceros.
 * Renueva antes de que el token venza (T017) y, ante un `401`, renueva **una vez** (compartida entre llamadas) y reintenta;
 * si no se puede, el `401` sigue hacia `errorInterceptor`, que cierra la sesión (FR-008, SC-002).
 * Va **después** de `errorInterceptor` en `withInterceptors`, para resolver el `401` antes de que este lo vea.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith(inject(APP_CONFIG).adminApiBaseUrl) || !auth.token()) return next(req);

  let usedToken: string | null = null;
  const send = () => {
    usedToken = auth.token();
    return next(withBearer(req, usedToken));
  };
  const ready: Observable<unknown> = auth.needsRefresh() ? auth.refresh().pipe(catchError(() => of(null))) : of(null);

  return ready.pipe(
    switchMap(send),
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401 || !auth.session()?.refreshToken) return throwError(() => err);
      // Otra llamada ya renovó mientras esta iba en camino: basta con reintentar con el token nuevo.
      if (auth.token() !== usedToken) return send();
      return auth.refresh().pipe(
        catchError(() => throwError(() => err)),
        map(() => null),
        switchMap(send),
      );
    }),
  );
};

function withBearer(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Reacciona a 401/403/409/503 de forma centralizada y relanza el error para que cada llamada decida el resto.
 * No actúa sobre el servicio de identidad ni sobre `/admin/me`: esos errores los muestra el login (FR-003, FR-005).
 * El 409 de «ya tiene alta» (`BA-SEC-ALREADY-ENROLLED`) no es un conflicto de versión: lo muestra el diálogo de alta. Tampoco el de «ya hay una
 * solicitud pendiente» (`BA-CRE-3512`): su texto lo muestra quien pidió el cambio (el diálogo global tiene un texto fijo que no lo distingue).
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const feedback = inject(ErrorFeedbackService);
  const config = inject(APP_CONFIG);
  const isSessionCall = req.url.startsWith(config.authBaseUrl) || req.url === `${config.adminApiBaseUrl}/me`;
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && !isSessionCall) {
        switch (err.status) {
          case 401: feedback.unauthorized(); break;
          case 403: void feedback.forbidden(); break;
          case 409: {
            const code = readApiError(err).code;
            if (code !== ALREADY_ENROLLED && code !== PENDING_REQUEST) void feedback.conflict();
            break;
          }
          case 503: feedback.keyUnavailable(); break;
        }
      }
      return throwError(() => err);
    }),
  );
};
