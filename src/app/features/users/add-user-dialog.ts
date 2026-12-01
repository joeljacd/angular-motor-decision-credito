import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { User } from '@core/auth/auth.models';
import { I18nService, TPipe } from '@core/i18n';
import { UsersStore } from '@core/state/users.store';
import { ToastService, UiButton, UiFormField, UiInput, UiModalFrame } from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-008, FR-013) · tasks.md (T020, T039)

/** Largos máximos del backend (`SecurityUserCreate`). */
export const USERNAME_MAX = 128;
export const EMAIL_MAX = 256;

/**
 * Pre-alta: usuario de red y correo, los dos obligatorios. No se consulta el directorio (el backend no lo ofrece):
 * la persona queda pendiente y sin perfil, y su nombre llega con el primer ingreso. El perfil se asigna en Perfiles.
 */
@Component({
  selector: 'app-add-user-dialog',
  imports: [ReactiveFormsModule, TPipe, UiModalFrame, UiFormField, UiInput, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './add-user-dialog.scss',
  templateUrl: './add-user-dialog.html',
})
export class AddUserDialog {
  protected readonly ref = inject<DialogRef<User>>(DialogRef);
  private readonly store = inject(UsersStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.maxLength(USERNAME_MAX)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(EMAIL_MAX)]],
  });
  protected readonly saving = signal(false);
  /** Error del servicio sobre el usuario (p. ej. «ya tiene alta»): clave de texto, vacío = sin error. */
  protected readonly usernameError = signal('');
  /** Otro error del servicio: clave de texto, vacío = sin error. */
  protected readonly error = signal('');

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.usernameError.set('');
      this.error.set('');
    });
  }

  protected save(): void {
    if (this.saving()) return;
    if (this.form.invalid) return void this.form.markAllAsTouched();
    const { username, email } = this.form.getRawValue();
    this.saving.set(true);
    this.store.create(username, email).subscribe({
      next: (user) => {
        this.toast.success(this.i18n.t('users.toast.created', { username: user.username }));
        this.ref.close(user);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const info = readApiError(err);
        if (info.code === 'BA-SEC-ALREADY-ENROLLED' || info.fields.includes('username')) {
          this.usernameError.set(errorMessageKey(info));
        } else {
          this.error.set(errorMessageKey(info));
        }
      },
    });
  }
}
