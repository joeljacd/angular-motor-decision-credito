import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { User } from '@core/auth/auth.models';
import { I18nService, TPipe } from '@core/i18n';
import { UserEdit, UsersStore } from '@core/state/users.store';
import {
  ToastService,
  UiAlert,
  UiButton,
  UiFormField,
  UiInput,
  UiModalFrame,
  UiOption,
  UiRadioGroup,
} from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-008, FR-013) · tasks.md (T021)

export interface EditUserData {
  user: User;
  /** Nombre del perfil asignado (null = sin perfil). */
  profileName: string | null;
  /** Motivo (clave de texto) por el que no se puede inactivar; null si se puede. */
  blockedReason: string | null;
}

type Enabled = 'enabled' | 'disabled';

/** Edición de una persona: cargo y estado. Nombre y correo vienen del AD y el perfil se asigna en Perfiles (solo lectura). */
@Component({
  selector: 'app-edit-user-dialog',
  imports: [
    ReactiveFormsModule,
    TPipe,
    UiModalFrame,
    UiFormField,
    UiInput,
    UiRadioGroup,
    UiButton,
    UiAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './edit-user-dialog.scss',
  templateUrl: './edit-user-dialog.html',
})
export class EditUserDialog {
  protected readonly ref = inject<DialogRef<User>>(DialogRef);
  protected readonly data = inject<EditUserData>(DIALOG_DATA);
  private readonly store = inject(UsersStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  /** Datos mostrados; tras un conflicto se reemplazan por los actuales. */
  protected readonly user = signal(this.data.user);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    jobTitle: [this.data.user.jobTitle, [Validators.maxLength(120)]],
    enabled: [this.enabledOf(this.data.user)],
  });
  protected readonly statusOptions = computed<UiOption<Enabled>[]>(() => [
    { value: 'enabled', label: this.i18n.t('users.edit.enabled') },
    { value: 'disabled', label: this.i18n.t('users.edit.disabled') },
  ]);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  private readonly current = computed(() =>
    this.store.items().find((u) => u.username === this.data.user.username),
  );

  constructor() {
    if (this.data.user.status !== 'inactive' && this.data.blockedReason)
      this.form.controls.enabled.disable();
    // Tras un 409 el store recarga: se muestran los datos actuales para revisar y reintentar.
    effect(() => {
      const current = this.current();
      if (
        current &&
        this.error() === 'sec.error.conflict' &&
        current.rowVersion !== untracked(this.user).rowVersion
      ) {
        untracked(() => this.reset(current));
      }
    });
  }

  protected save(): void {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const changes = this.changes();
    if (!Object.keys(changes).length) return void this.ref.close();
    this.saving.set(true);
    this.error.set('');
    this.store.update(this.user().username, changes).subscribe({
      next: (user) => {
        this.toast.success(this.i18n.t('users.toast.saved'));
        this.ref.close(user);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(errorMessageKey(readApiError(err)));
      },
    });
  }

  private changes(): UserEdit {
    const user = this.user();
    const { jobTitle, enabled } = this.form.getRawValue();
    const changes: UserEdit = {};
    if (jobTitle.trim() !== user.jobTitle) changes.jobTitle = jobTitle.trim();
    if (enabled !== this.enabledOf(user))
      changes.status = enabled === 'disabled' ? 'inactive' : 'active'; // el servicio decide activo o pendiente
    return changes;
  }

  private reset(user: User): void {
    this.user.set(user);
    this.form.reset({ jobTitle: user.jobTitle, enabled: this.enabledOf(user) });
  }

  private enabledOf(user: User): Enabled {
    return user.status === 'inactive' ? 'disabled' : 'enabled';
  }
}
