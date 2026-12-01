import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { provideTestApp } from '../../testing';
import { authGuard, guestGuard, permissionGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { OptionKey } from './permissions';

// Origen: specs/001-login/spec.md (FR-006, FR-010) · tasks.md (T005)
// Origen: specs/002-modulo-seguridad/spec.md (FR-006) · tasks.md (T019)

describe('guards de autenticación', () => {
  let auth: AuthService;
  let injector: EnvironmentInjector;

  const state = (url: string) => ({ url }) as RouterStateSnapshot;
  const route = (option?: OptionKey) => ({ data: option ? { option } : {} }) as unknown as ActivatedRouteSnapshot;
  const run = <T>(fn: () => T) => runInInjectionContext(injector, fn);
  const asTree = (value: unknown) => value as UrlTree;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    auth = TestBed.inject(AuthService);
    injector = TestBed.inject(EnvironmentInjector);
  });

  it('authGuard sin sesión redirige a /login conservando la URL de retorno', () => {
    const result = run(() => authGuard(route(), state('/flows/review')));
    expect(asTree(result).toString()).toBe('/login?returnUrl=%2Fflows%2Freview');
  });

  it('authGuard sin sesión en la raíz redirige a /login sin returnUrl', () => {
    expect(asTree(run(() => authGuard(route(), state('/')))).toString()).toBe('/login');
  });

  it('con sesión, authGuard deja pasar y guestGuard manda al inicio', async () => {
    await firstValueFrom(auth.login('mfcevallos', 'x'));
    expect(run(() => authGuard(route(), state('/flows')))).toBe(true);
    expect(asTree(run(() => guestGuard(route(), state('/login')))).toString()).toBe('/');
  });

  it('sin sesión, guestGuard deja ver el login', () => {
    expect(run(() => guestGuard(route(), state('/login')))).toBe(true);
  });

  it('permissionGuard deja pasar una ruta sin opción declarada', () => {
    expect(run(() => permissionGuard(route(), state('/x')))).toBe(true);
  });

  it('permissionGuard deja pasar la opción que el usuario tiene y manda a /403 la que no', async () => {
    await firstValueFrom(auth.login('mfcevallos', 'x'));
    const granted = auth.me()!.opts[0];
    expect(run(() => permissionGuard(route(granted), state('/x')))).toBe(true);

    const denied = (['users', 'profiles', 'integrity', 'history', 'requests', 'flows', 'home'] as OptionKey[]).find((o) => !auth.can(o));
    if (denied) {
      expect(asTree(run(() => permissionGuard(route(denied), state('/x')))).toString()).toBe('/403');
    }
  });

  it('sin sesión, permissionGuard manda a /403 cualquier opción', () => {
    expect(asTree(run(() => permissionGuard(route('users'), state('/users')))).toString()).toBe('/403');
  });

  it('ver «Usuarios» depende de la opción de pantalla users: sin ella va a «sin permiso»', async () => {
    await firstValueFrom(auth.login('lmora', 'x')); // Aprobador: sin la opción users
    expect(auth.can('users')).toBe(false);
    expect(asTree(run(() => permissionGuard(route('users'), state('/users')))).toString()).toBe('/403');

    await firstValueFrom(auth.login('mfcevallos', 'x')); // Administrador: con users y cap.security.admin
    expect(run(() => permissionGuard(route('users'), state('/users')))).toBe(true);
    expect(auth.me()?.canAdminSecurity).toBe(true);
  });
});
