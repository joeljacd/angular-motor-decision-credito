import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ModalService } from '../../shared/ui/modal/modal.service';
import { AuthService } from '../auth/auth.service';
import { SystemStatusStore } from '../state/system-status.store';
import { provideTestApp } from '../../testing';
import { ErrorFeedbackService } from './error-feedback.service';

// Origen: specs/001-login/spec.md (FR-008, FR-010) · tasks.md (T008, T016)

describe('ErrorFeedbackService', () => {
  let feedback: ErrorFeedbackService;
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    feedback = TestBed.inject(ErrorFeedbackService);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  it('401 con sesión: la cierra y vuelve al login con la URL de retorno (FR-008)', async () => {
    await firstValueFrom(auth.login('mfcevallos', 'x'));
    vi.spyOn(router, 'url', 'get').mockReturnValue('/flows');
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    feedback.unauthorized();
    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/flows', reason: 'expired' } });
  });

  it('401 sin sesión no hace nada', () => {
    const navigate = vi.spyOn(router, 'navigate');
    feedback.unauthorized();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('503 marca la llave como no disponible', () => {
    feedback.keyUnavailable();
    expect(TestBed.inject(SystemStatusStore).keyUnavailable()).toBe(true);
  });

  it.each(['forbidden', 'conflict'] as const)('%s abre su diálogo', async (method) => {
    const open = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue(undefined as never);
    await feedback[method]();
    expect(open).toHaveBeenCalledTimes(1);
  });
});
