import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthFailure, authFailureOf } from '@core/api/auth.api';
import { AuthService } from '@core/auth';
import { APP_CONFIG } from '@core/config/app-config';
import { I18nKey, I18nService, TPipe } from '@core/i18n';
import { ThemeService } from '@core/theme';
import { ToastService, UiAlert, UiBlueprint, UiButton, UiFormField, UiIcon, UiInput } from '@shared/ui';
import { BootOverlay } from './boot-overlay';

// Origen: specs/001-login/spec.md (FR-003, FR-004, FR-005, FR-010, FR-014) · tasks.md (T001, T003, T022)

const BOOT_STEPS = ['boot.step1', 'boot.step2', 'boot.step3'] as const;
const FLOW_STEPS = ['1', '2', '3', '4'] as const;

/** Mensaje por motivo de rechazo: cada uno distinto (FR-003). */
const FAILURE_MESSAGE: Record<AuthFailure, I18nKey> = {
  'invalid-credentials': 'login.invalid',
  'no-access': 'login.noAccess',
  'not-enrolled': 'login.notEnrolled',
  service: 'login.error',
};

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, UiButton, UiInput, UiFormField, UiAlert, UiIcon, UiBlueprint, BootOverlay, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './login-page.scss',
  templateUrl: './login-page.html',
})
export class LoginPage implements OnDestroy {
  protected readonly config = inject(APP_CONFIG);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  protected readonly flowSteps = FLOW_STEPS;
  protected readonly domainPrefix = `${this.config.adDomain}\\`;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly booting = signal(false);
  private readonly bootIndex = signal(0);
  protected readonly bootStep = computed(() => this.i18n.t(BOOT_STEPS[Math.min(this.bootIndex(), BOOT_STEPS.length - 1)]));
  protected readonly demoHint = computed(() =>
    this.config.useMocks && this.config.demoUsers.length ? this.i18n.t('login.demo', { users: this.config.demoUsers.join(' · ') }) : '',
  );

  private timers: ReturnType<typeof setTimeout>[] = [];
  private ticker?: ReturnType<typeof setInterval>;

  protected submit(): void {
    if (this.loading()) return;
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.i18n.t('login.required'));
      return;
    }
    const { username, password } = this.form.getRawValue();
    this.loading.set(true);
    this.auth.login(username.trim().toLowerCase(), password).subscribe({
      next: (me) => {
        this.form.controls.password.reset('');
        this.loading.set(false);
        this.startBoot(me.name);
      },
      error: (err: unknown) => {
        this.form.controls.password.reset('');
        this.loading.set(false);
        this.error.set(this.i18n.t(FAILURE_MESSAGE[authFailureOf(err)]));
      },
    });
  }

  /** Transición breve mientras se "prepara el espacio de trabajo"; luego navega al destino. */
  private startBoot(name: string): void {
    this.booting.set(true);
    this.bootIndex.set(0);
    this.ticker = setInterval(() => this.bootIndex.update((i) => i + 1), 550);
    this.timers.push(
      setTimeout(() => {
        clearInterval(this.ticker);
        void this.router.navigateByUrl(this.safeReturnUrl()).then(() => {
          this.booting.set(false);
          this.toast.success(this.i18n.t('shell.welcome', { name }));
        });
      }, 1700),
    );
  }

  /** Solo rutas internas (evita open-redirect vía ?returnUrl=https://…). */
  private safeReturnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login') ? url : '/';
  }

  ngOnDestroy(): void {
    clearInterval(this.ticker);
    this.timers.forEach(clearTimeout);
  }
}
