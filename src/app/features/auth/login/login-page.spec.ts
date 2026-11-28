import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '@core/auth';
import { MeInfo } from '@core/auth/auth.models';
import { provideTestApp } from '../../../testing';
import { LoginPage } from './login-page';

// Origen: specs/001-login/spec.md (FR-003, FR-004, FR-010, SC-001) · tasks.md (T003)

const ME = { id: 'u1', name: 'Ana Pérez', opts: ['home'] } as unknown as MeInfo;

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let page: LoginPage;
  let auth: AuthService;
  let router: Router;

  const setup = (returnUrl: string | null = null) => {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApp(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) } } },
      ],
    });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(LoginPage);
    page = fixture.componentInstance;
  };

  const fill = (username: string, password: string) => {
    (page as unknown as { form: { setValue(v: unknown): void } }).form.setValue({ username, password });
  };
  const submit = () => (page as unknown as { submit(): void }).submit();
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('se crea con el formulario vacío y sin error', async () => {
    setup();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('form')).not.toBeNull();
    expect(el.querySelectorAll('input').length).toBe(2);
    expect(el.querySelector('ui-alert')).toBeNull();
  });

  it('con campos vacíos no llama al servicio y avisa que son requeridos', async () => {
    setup();
    const login = vi.spyOn(auth, 'login');
    submit();
    fixture.detectChanges();
    expect(login).not.toHaveBeenCalled();
    expect(text()).toContain('Ingresa tu usuario de red y contraseña.');
  });

  it('normaliza el usuario (minúsculas, sin espacios) y no toca la contraseña', async () => {
    setup();
    const login = vi.spyOn(auth, 'login').mockReturnValue(new Subject<MeInfo>());
    fill('  APerez ', ' Clave Secreta ');
    submit();
    expect(login).toHaveBeenCalledWith('aperez', ' Clave Secreta ');
  });

  it('un 401 muestra «incorrectos», quita el estado de carga y no abre sesión', async () => {
    setup();
    vi.spyOn(auth, 'login').mockReturnValue(throwError(() => ({ status: 401 })));
    fill('aperez', 'mala');
    submit();
    fixture.detectChanges();
    expect(text()).toContain('Usuario o contraseña incorrectos.');
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('un error de servicio o de red muestra un mensaje distinto al de credenciales', async () => {
    setup();
    vi.spyOn(auth, 'login').mockReturnValue(throwError(() => ({ status: 503 })));
    fill('aperez', 'x');
    submit();
    fixture.detectChanges();
    expect(text()).toContain('No fue posible iniciar sesión. Intenta nuevamente.');
    expect(text()).not.toContain('incorrectos');
  });

  it('mientras hay un envío en curso el segundo envío se ignora', () => {
    setup();
    const login = vi.spyOn(auth, 'login').mockReturnValue(new Subject<MeInfo>());
    fill('aperez', 'x');
    submit();
    submit();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('un login correcto limpia la contraseña, muestra la transición y navega a la pantalla por defecto', async () => {
    setup();
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(auth, 'login').mockReturnValue(of(ME));
    fill('aperez', 'x');
    submit();
    fixture.detectChanges();
    expect((page as unknown as { form: { getRawValue(): { password: string } } }).form.getRawValue().password).toBe('');
    expect(fixture.nativeElement.querySelector('app-boot-overlay')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1800);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('respeta un returnUrl interno', async () => {
    setup('/flows/review');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(auth, 'login').mockReturnValue(of(ME));
    fill('aperez', 'x');
    submit();
    await vi.advanceTimersByTimeAsync(1800);
    expect(navigate).toHaveBeenCalledWith('/flows/review');
  });

  it.each(['https://sitio-externo.test/x', '//sitio-externo.test', '/login?x=1'])('ignora el returnUrl no permitido %s', async (returnUrl) => {
    setup(returnUrl);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(auth, 'login').mockReturnValue(of(ME));
    fill('aperez', 'x');
    submit();
    await vi.advanceTimersByTimeAsync(1800);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('al destruirse cancela los temporizadores de la transición', async () => {
    setup();
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(auth, 'login').mockReturnValue(of(ME));
    fill('aperez', 'x');
    submit();
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(3000);
    expect(navigate).not.toHaveBeenCalled();
  });
});
