import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom, Subject } from 'rxjs';
import { AuthApi, AuthError } from '../api/auth.api';
import { MOCK_WRONG_PASSWORD } from '../api/mock/mock-apis';
import { provideTestApp } from '../../testing';
import { MeInfo, Session } from './auth.models';
import { AuthService } from './auth.service';
import { CLOCK } from './clock';

// Origen: specs/001-login/spec.md (FR-001, FR-002, FR-005, FR-008, FR-009, FR-011, SC-005) · tasks.md (T006, T013, T017, T018, T019)

const STORED = 'bamz.portal.session';

describe('AuthService', () => {
  let auth: AuthService;
  let api: AuthApi;
  let now: number;

  const configure = () => {
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: CLOCK, useValue: () => now }] });
    auth = TestBed.inject(AuthService);
    api = TestBed.inject(AuthApi);
  };
  const stored = () => JSON.parse(sessionStorage.getItem(STORED) ?? 'null') as Session | null;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    now = Date.parse('2026-11-29T10:00:00Z');
    configure();
  });

  describe('login', () => {
    it('válido: abre la sesión con tokens solo en sessionStorage y sin la contraseña (SC-005)', async () => {
      const me = await firstValueFrom(auth.login('mfcevallos', 'Clave-Secreta'));
      expect(auth.isAuthenticated()).toBe(true);
      expect(me.opts.length).toBeGreaterThan(0);
      expect(auth.firstAllowedScreen()).not.toBeNull();
      expect(auth.token()).toBe(stored()?.accessToken);
      expect(stored()).toMatchObject({ userId: 'mfcevallos', expiresAt: new Date(now + 15 * 60_000).toISOString() });
      expect(stored()?.refreshToken).toBeTruthy();
      expect(sessionStorage.getItem(STORED)).not.toContain('Clave-Secreta');
      expect(localStorage.length).toBe(0);
    });

    it('contraseña incorrecta: «invalid-credentials» y nada guardado', async () => {
      await expect(firstValueFrom(auth.login('mfcevallos', MOCK_WRONG_PASSWORD))).rejects.toMatchObject({
        reason: 'invalid-credentials',
      });
      expect(auth.isAuthenticated()).toBe(false);
      expect(stored()).toBeNull();
    });

    it('usuario sin pre-alta: «not-enrolled», descarta la sesión y revoca el refresh token (FR-005)', async () => {
      const revoke = vi.spyOn(api, 'revoke');
      await expect(firstValueFrom(auth.login('nadie', 'x'))).rejects.toMatchObject({ reason: 'not-enrolled', status: 403 });
      expect(auth.session()).toBeNull();
      expect(stored()).toBeNull();
      expect(revoke).toHaveBeenCalledTimes(1);
    });

    it('persona inactiva: «no-access»', async () => {
      await expect(firstValueFrom(auth.login('dandrade', 'x'))).rejects.toMatchObject({ reason: 'no-access' });
      expect(auth.isAuthenticated()).toBe(false);
    });
  });

  describe('permisos', () => {
    it('sin sesión no hay pantalla ni permiso', () => {
      expect(auth.firstAllowedScreen()).toBeNull();
      expect(auth.can('home')).toBe(false);
    });

    it('con sesión, can() sigue las opciones de /admin/me', async () => {
      const me = await firstValueFrom(auth.login('mfcevallos', 'x'));
      expect(auth.can(me.opts[0])).toBe(true);
      expect(auth.can('cap.security.admin')).toBe(me.canAdminSecurity);
    });
  });

  describe('cierre de sesión', () => {
    it('limpia la pestaña, revoca el refresh token y no deja nada en localStorage', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      const revoke = vi.spyOn(api, 'revoke');
      auth.logout();
      expect(revoke).toHaveBeenCalledWith(expect.objectContaining({ userId: 'mfcevallos' }));
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.can('home')).toBe(false);
      expect(stored()).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('si la revocación falla, igual cierra', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      const failing = new Subject<void>();
      vi.spyOn(api, 'revoke').mockReturnValue(failing);
      auth.logout();
      failing.error(new Error('red'));
      expect(auth.session()).toBeNull();
    });

    it('sin sesión no revoca nada', () => {
      const revoke = vi.spyOn(api, 'revoke');
      auth.logout();
      expect(revoke).not.toHaveBeenCalled();
    });

    it('el cierre en otra pestaña cierra esta y vuelve al login (FR-009)', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      window.dispatchEvent(new StorageEvent('storage', { key: 'bamz.portal.logout', newValue: '1' }));
      expect(auth.session()).toBeNull();
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });

    it('ignora otros eventos de almacenamiento', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      window.dispatchEvent(new StorageEvent('storage', { key: 'bamz.portal.theme', newValue: 'dark' }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'bamz.portal.logout', newValue: null }));
      expect(auth.isAuthenticated()).toBe(true);
    });
  });

  describe('renovación', () => {
    it('needsRefresh: falso con token vigente, verdadero a menos de un minuto del vencimiento', async () => {
      expect(auth.needsRefresh()).toBe(false);
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      expect(auth.needsRefresh()).toBe(false);
      now += 14 * 60_000 + 30_000;
      expect(auth.needsRefresh()).toBe(true);
    });

    it('llamadas simultáneas comparten una sola renovación y guardan los tokens nuevos (SC-002)', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      const reply = new Subject<Session>();
      const refresh = vi.spyOn(api, 'refresh').mockReturnValue(reply);
      const results = Promise.all([firstValueFrom(auth.refresh()), firstValueFrom(auth.refresh()), firstValueFrom(auth.refresh())]);
      const renewed = { ...auth.session()!, accessToken: 'nuevo', expiresAt: new Date(now + 900_000).toISOString() };
      reply.next(renewed);
      reply.complete();
      expect(await results).toEqual([renewed, renewed, renewed]);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(auth.token()).toBe('nuevo');
      expect(stored()?.accessToken).toBe('nuevo');
      // Terminada la renovación, la siguiente vuelve a llamar al servicio.
      firstValueFrom(auth.refresh()).catch(() => undefined);
      expect(refresh).toHaveBeenCalledTimes(2);
    });

    it('sin sesión la renovación falla', async () => {
      await expect(firstValueFrom(auth.refresh())).rejects.toBeInstanceOf(AuthError);
    });
  });

  describe('restore (FR-011)', () => {
    const reopen = () => {
      TestBed.resetTestingModule();
      configure();
    };

    it('sin sesión guardada devuelve false', async () => {
      expect(await firstValueFrom(auth.restore())).toBe(false);
    });

    it('una sesión con formato viejo o incompleto se descarta', async () => {
      sessionStorage.setItem(STORED, JSON.stringify({ token: 'viejo', userId: 'mfcevallos' }));
      expect(await firstValueFrom(auth.restore())).toBe(false);
      expect(sessionStorage.getItem(STORED)).toBeNull();
    });

    it('rehidrata una sesión vigente sin renovar', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      reopen();
      const refresh = vi.spyOn(api, 'refresh');
      expect(await firstValueFrom(auth.restore())).toBe(true);
      expect(auth.isAuthenticated()).toBe(true);
      expect(refresh).not.toHaveBeenCalled();
    });

    it('con el token vencido renueva primero y luego valida con /admin/me', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      now += 20 * 60_000;
      reopen();
      const refresh = vi.spyOn(api, 'refresh');
      expect(await firstValueFrom(auth.restore())).toBe(true);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(Date.parse(auth.session()!.expiresAt)).toBeGreaterThan(now);
    });

    it('si la renovación falla vuelve al login (false) y borra lo guardado', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      now += 20 * 60_000;
      reopen();
      const failing = new Subject<Session>();
      vi.spyOn(api, 'refresh').mockReturnValue(failing);
      const result = firstValueFrom(auth.restore());
      failing.error(new AuthError('invalid-credentials', 400));
      expect(await result).toBe(false);
      expect(stored()).toBeNull();
    });

    it('si /admin/me ya no da acceso devuelve false', async () => {
      await firstValueFrom(auth.login('mfcevallos', 'x'));
      reopen();
      const me = new Subject<MeInfo>();
      vi.spyOn(api, 'me').mockReturnValue(me);
      const result = firstValueFrom(auth.restore());
      me.error(new AuthError('no-access', 403));
      expect(await result).toBe(false);
      expect(auth.isAuthenticated()).toBe(false);
    });
  });

  it('switchUser (solo demo) abre la sesión del usuario elegido', async () => {
    const me = await firstValueFrom(auth.switchUser('lmora'));
    expect(me.id).toBe('lmora');
    expect(auth.session()?.userId).toBe('lmora');
  });
});
