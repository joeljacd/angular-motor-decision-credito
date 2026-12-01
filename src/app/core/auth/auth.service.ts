import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { AuthApi, AuthError } from '../api/auth.api';
import { STORAGE_PREFIX, StorageService } from '../storage/storage.service';
import { MeInfo, Session } from './auth.models';
import { CLOCK } from './clock';
import { OptionKey, SCREEN_KEYS, ScreenKey } from './permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-006) · tasks.md (T007)
// Origen: specs/001-login/spec.md (FR-001, FR-002, FR-005, FR-008, FR-009, FR-011) · tasks.md (T013, T014, T016, T017, T018, T019)

const SESSION_KEY = 'session';
/** Señal de cierre de sesión entre pestañas (va por `localStorage` solo como aviso: sin tokens). */
const LOGOUT_SIGNAL = 'logout';
/** Se renueva el token de acceso cuando le falta menos que esto para vencer. */
const REFRESH_MARGIN_MS = 60_000;

/**
 * Estado de autenticación y permisos (signals). La sesión vive solo en `sessionStorage` (se pierde al cerrar la pestaña);
 * nunca en `localStorage`, la URL ni los logs. Las capacidades salen de `/admin/me` y se usan en guards y plantillas
 * (`auth.can('cap.security.admin')`); los roles del motor van en `me().canApprove`, etc.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly storage = inject(StorageService);
  private readonly clock = inject(CLOCK);
  private readonly router = inject(Router);

  private readonly _session = signal<Session | null>(null);
  private readonly _me = signal<MeInfo | null>(null);
  /** Renovación en curso, compartida por todas las llamadas que la necesitan (una sola a la vez, FR-008). */
  private refreshing: Observable<Session> | null = null;

  readonly session = this._session.asReadonly();
  /** Usuario autenticado (null si no hay sesión). */
  readonly me = this._me.asReadonly();
  readonly token = computed(() => this._session()?.accessToken ?? null);
  readonly isAuthenticated = computed(() => this._session() !== null && this._me() !== null);
  /** Primera pantalla a la que el usuario tiene acceso (destino tras el login). */
  readonly firstAllowedScreen = computed<ScreenKey | null>(() => {
    const opts = this._me()?.opts ?? [];
    return SCREEN_KEYS.find((k) => opts.includes(k)) ?? null;
  });

  constructor() {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_PREFIX + LOGOUT_SIGNAL && event.newValue && this._session()) {
        this.clear();
        void this.router.navigate(['/login']);
      }
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  login(username: string, password: string): Observable<MeInfo> {
    return this.api.login(username, password).pipe(switchMap((session) => this.establish(session)));
  }

  /**
   * Rehidrata la sesión guardada al arrancar: renueva el token si ya venció y la valida con `/admin/me` (FR-011).
   * Nunca falla: devuelve false si no hay sesión válida.
   */
  restore(): Observable<boolean> {
    const saved = this.storage.session.get<Session>(SESSION_KEY);
    if (!saved?.accessToken || !saved.refreshToken) {
      this.storage.session.remove(SESSION_KEY);
      return of(false);
    }
    const ready = this.expiresSoon(saved) ? this.api.refresh(saved) : of(saved);
    return ready.pipe(
      switchMap((session) => this.establish(session)),
      map(() => true),
      catchError(() => {
        this.clear();
        return of(false);
      }),
    );
  }

  /** Solo demo ("Ver el portal como…"). */
  switchUser(userId: string): Observable<MeInfo> {
    return this.api.impersonate(userId).pipe(switchMap((session) => this.establish(session)));
  }

  /** ¿Conviene renovar antes de la próxima llamada? (renovación preventiva, T017). */
  needsRefresh(): boolean {
    const session = this._session();
    return !!session?.refreshToken && this.expiresSoon(session);
  }

  /** Renueva los tokens; las llamadas simultáneas comparten la misma renovación (SC-002). */
  refresh(): Observable<Session> {
    const current = this._session();
    if (!current?.refreshToken) return throwError(() => new AuthError('service'));
    this.refreshing ??= this.api.refresh(current).pipe(
      tap((session) => {
        this._session.set(session);
        if (this._me()) this.storage.session.set(SESSION_KEY, session);
      }),
      finalize(() => (this.refreshing = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshing;
  }

  /** Cierra la sesión: revoca el refresh token (si falla, igual cierra), limpia la pestaña y avisa a las demás (FR-009). */
  logout(): void {
    const session = this._session();
    if (session) this.revokeQuietly(session);
    this.clear();
    this.storage.local.set(LOGOUT_SIGNAL, this.clock());
    this.storage.local.remove(LOGOUT_SIGNAL);
  }

  can(option: OptionKey): boolean {
    return this._me()?.opts.includes(option) ?? false;
  }

  private establish(session: Session): Observable<MeInfo> {
    this._session.set(session); // antes de /me para que el interceptor ya envíe el token
    return this.api.me(session).pipe(
      tap((me) => {
        this._me.set(me);
        this.storage.session.set(SESSION_KEY, this._session());
      }),
      catchError((err: unknown) => {
        // Sin acceso o sin pre-alta (403/404): la sesión que se abrió se descarta (FR-005).
        const current = this._session();
        if (current) this.revokeQuietly(current);
        this.clear();
        return throwError(() => err);
      }),
    );
  }

  private clear(): void {
    this._session.set(null);
    this._me.set(null);
    this.storage.session.remove(SESSION_KEY);
  }

  private expiresSoon(session: Session): boolean {
    return Date.parse(session.expiresAt) - this.clock() < REFRESH_MARGIN_MS;
  }

  private revokeQuietly(session: Session): void {
    this.api.revoke(session).subscribe({ error: () => undefined });
  }
}
