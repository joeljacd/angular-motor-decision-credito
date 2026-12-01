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
import { ProfileDraft } from '@core/api/profiles.api';
import { AuthService } from '@core/auth';
import { EngineRole, Profile } from '@core/auth/auth.models';
import { OptionKey } from '@core/auth/permissions';
import { I18nService, TPipe } from '@core/i18n';
import { ProfilesStore } from '@core/state/profiles.store';
import {
  applyProfileSave,
  canRemoveMember,
  checkProfileSave,
  leavesEngineWithoutApprover,
  NEW_PROFILE_ID,
  ProfileShape,
  SecurityState,
} from '@core/state/security-rules';
import { UsersStore } from '@core/state/users.store';
import {
  ModalService,
  ToastService,
  UiAlert,
  UiButton,
  UiFormField,
  UiInput,
  UiModalFrame,
} from '@shared/ui';
import { ProfileMembersPicker } from './profile-members-picker';
import { ProfileModulesPicker } from './profile-modules-picker';
import { ProfileRolesPicker } from './profile-roles-picker';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-008, FR-012, FR-015) · tasks.md (T030)

export interface ProfileFormData {
  /** null = perfil nuevo. */
  profile: Profile | null;
}

/**
 * Crear o editar un perfil en una sola pantalla: datos, módulos con opciones y acciones, roles del motor y personas.
 * Guardar es una sola operación; antes se confirma el resumen de personas que se agregan, quitan o cambian de perfil.
 */
@Component({
  selector: 'app-profile-form-dialog',
  imports: [
    ReactiveFormsModule,
    TPipe,
    UiModalFrame,
    UiFormField,
    UiInput,
    UiButton,
    UiAlert,
    ProfileModulesPicker,
    ProfileRolesPicker,
    ProfileMembersPicker,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './profile-form-dialog.scss',
  templateUrl: './profile-form-dialog.html',
})
export class ProfileFormDialog {
  protected readonly ref = inject<DialogRef<Profile>>(DialogRef);
  protected readonly data = inject<ProfileFormData>(DIALOG_DATA);
  protected readonly users = inject(UsersStore);
  protected readonly profiles = inject(ProfilesStore);
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly editing = this.data.profile !== null;
  protected readonly id = this.data.profile?.id ?? NEW_PROFILE_ID;
  protected readonly me = computed(() => this.auth.me()?.id);

  /** Perfil mostrado; tras un conflicto se reemplaza por el actual. */
  private readonly shown = signal<Profile | null>(this.data.profile);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    code: [this.data.profile?.code ?? '', [Validators.required, Validators.maxLength(20)]],
    name: [this.data.profile?.name ?? '', [Validators.required, Validators.maxLength(80)]],
    description: [this.data.profile?.description ?? '', [Validators.maxLength(200)]],
  });
  protected readonly options = signal<OptionKey[]>(
    this.data.profile ? [...this.data.profile.options] : ['home'],
  );
  protected readonly roles = signal<EngineRole[]>(
    this.data.profile ? [...this.data.profile.roles] : [],
  );
  protected readonly members = signal<string[]>(
    this.data.profile ? [...this.data.profile.members] : [],
  );
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  private readonly state = computed<SecurityState>(() => ({
    users: this.users.items(),
    profiles: this.profiles.items(),
  }));
  private readonly shape = computed<ProfileShape>(() => ({
    options: this.options(),
    roles: this.roles(),
    members: this.members(),
  }));

  /** Personas activas del perfil (aviso de que el cambio aplica al instante). */
  protected readonly activeMembers = computed(
    () => this.users.items().filter((u) => u.profile === this.id && u.status === 'active').length,
  );
  protected readonly lockApprove = computed(() =>
    leavesEngineWithoutApprover(
      this.state(),
      this.id,
      this.roles().filter((r) => r !== 'approve'),
    ),
  );

  /** Casillas de personas que no se pueden cambiar: uno mismo (si ya tiene perfil) y el último administrador. */
  protected readonly memberLocks = computed(() => {
    const locks = new Map<string, string>();
    const me = this.me();
    const self = me ? this.users.find(me) : undefined;
    if (self && self.profile !== null) locks.set(self.username, 'sec.error.BA-SEC-SELF');
    const applied = applyProfileSave(this.state(), this.id, this.shape());
    for (const u of this.users.items()) {
      if (u.profile !== this.id || locks.has(u.username)) continue;
      const broken = canRemoveMember(applied, u.username, me);
      if (broken) locks.set(u.username, `sec.error.${broken}`);
    }
    return locks;
  });

  private readonly current = computed(() =>
    this.editing ? this.profiles.byId().get(this.id) : undefined,
  );

  constructor() {
    // Tras un 409 el store recarga: se muestran los datos actuales para revisar y reintentar.
    effect(() => {
      const current = this.current();
      if (
        current &&
        this.error() === 'sec.error.conflict' &&
        current.rowVersion !== untracked(this.shown)?.rowVersion
      ) {
        untracked(() => this.reset(current));
      }
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) return this.form.markAllAsTouched();
    this.error.set('');
    const broken = checkProfileSave(this.state(), this.id, this.shape(), this.me());
    if (broken) return void this.error.set(`sec.error.${broken}`);
    if (!(await this.confirmMembers())) return;

    const { code, name, description } = this.form.getRawValue();
    const draft: ProfileDraft = {
      code,
      name,
      description,
      options: this.options(),
      roles: this.roles(),
      members: this.members(),
    };
    this.saving.set(true);
    const op = this.editing ? this.profiles.update(this.id, draft) : this.profiles.create(draft);
    op.subscribe({
      next: (result) => {
        this.toast.success(
          this.i18n.t(this.editing ? 'profiles.toast.saved' : 'profiles.toast.created'),
        );
        this.ref.close(result.profile);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const info = readApiError(err);
        if (info.code === 'BA-SEC-DUPLICATE' && info.fields.length) {
          const message = this.i18n.t('sec.error.BA-SEC-DUPLICATE');
          for (const field of info.fields) {
            const control = this.form.get(field);
            control?.setErrors({ duplicate: { message } });
            control?.markAsTouched();
          }
          return;
        }
        this.error.set(errorMessageKey(info));
      },
    });
  }

  /** Resumen de personas que se agregan, quitan (sin perfil) o cambian de perfil; sin cambios no pregunta. */
  private async confirmMembers(): Promise<boolean> {
    const before = this.shown()?.members ?? [];
    const now = this.members();
    const added = now.filter((m) => !before.includes(m));
    const removed = before.filter((m) => !now.includes(m));
    if (!added.length && !removed.length) return true;
    const moved = added
      .map((m) => this.users.find(m))
      .filter((u) => !!u && u.profile !== null && u.profile !== this.id)
      .map((u) => `${u!.name} (${this.profiles.nameOf(u!.profile) ?? '—'})`);
    const parts = [
      added.length ? this.i18n.t('profiles.form.summary.added', { n: added.length }) : '',
      removed.length ? this.i18n.t('profiles.form.summary.removed', { n: removed.length }) : '',
      moved.length ? this.i18n.t('profiles.form.summary.moved', { list: moved.join(', ') }) : '',
    ];
    return this.modal.confirm({
      title: this.i18n.t('profiles.form.summary.title'),
      message: parts.filter(Boolean).join(' '),
      confirmLabel: this.i18n.t('profiles.form.summary.confirm'),
      cancelLabel: this.i18n.t('common.cancel'),
    });
  }

  private reset(profile: Profile): void {
    this.shown.set(profile);
    this.form.reset({ code: profile.code, name: profile.name, description: profile.description });
    this.options.set([...profile.options]);
    this.roles.set([...profile.roles]);
    this.members.set([...profile.members]);
  }
}
