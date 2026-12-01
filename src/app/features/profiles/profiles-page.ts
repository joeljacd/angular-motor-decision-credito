import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { AuthService } from '@core/auth';
import { Profile } from '@core/auth/auth.models';
import { PERMISSION_MODULES } from '@core/auth/permission-catalog';
import { SCREEN_KEYS } from '@core/auth/permissions';
import { I18nService, TPipe } from '@core/i18n';
import { EMPTY_PROFILE_FILTERS, ProfileFilters, ProfilesStore } from '@core/state/profiles.store';
import { canDeactivateProfile } from '@core/state/security-rules';
import { describeChange, SecurityHistoryStore } from '@core/state/security-history.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { UsersStore } from '@core/state/users.store';
import {
  ModalService, ToastService, UiButton, UiCard, UiChangeLog, UiEmptyState, UiFilterBar, UiFormField, UiInput, UiOption, UiPageHeader, UiSelect,
  UiTab, UiTableSkeleton, UiTabs, UiTag,
} from '@shared/ui';
import { ProfileFormData, ProfileFormDialog } from './profile-form-dialog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-006, FR-012, FR-016) · tasks.md (T031, T040, T044)

/**
 * «Perfiles»: módulos con opciones y acciones, roles del motor y personas asignadas, más la pestaña «Historial».
 * Ver depende de la opción de pantalla `profiles`; crear, editar y (des)activar, de `cap.security.admin` (FR-006).
 */
@Component({
  selector: 'app-profiles-page',
  imports: [
    FormsModule, TPipe, UiPageHeader, UiButton, UiFilterBar, UiFormField, UiInput, UiSelect, UiCard, UiTag, UiEmptyState, UiTableSkeleton, UiTabs,
    UiChangeLog,
  ],
  providers: [SecurityHistoryStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './profiles-page.scss',
  templateUrl: './profiles-page.html',
})
export class ProfilesPage implements OnInit {
  protected readonly profiles = inject(ProfilesStore);
  private readonly users = inject(UsersStore);
  protected readonly history = inject(SecurityHistoryStore);
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  protected readonly locked = inject(SystemStatusStore).keyUnavailable;

  protected readonly canAdmin = computed(() => this.auth.me()?.canAdminSecurity ?? false);
  protected readonly screenKeys = SCREEN_KEYS;

  protected readonly tab = signal('profiles');
  protected readonly tabs = computed<UiTab[]>(() => [
    { key: 'profiles', label: this.i18n.t('sec.tab.profiles') },
    { key: 'history', label: this.i18n.t('sec.tab.history') },
  ]);

  protected readonly draft = signal<ProfileFilters>({ ...this.profiles.filters() });
  protected readonly moduleOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('profiles.filter.anyModule') },
    ...PERMISSION_MODULES.map((m) => ({ value: m.id, label: this.i18n.t(m.titleKey) })),
  ]);
  protected readonly statusOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('common.all') },
    { value: 'active', label: this.i18n.t('profile.status.active') },
    { value: 'inactive', label: this.i18n.t('profile.status.inactive') },
  ]);

  /** Motivo (clave de texto) por perfil activo que no se puede inactivar. */
  protected readonly blocked = computed(() => {
    const state = { users: this.users.items(), profiles: this.profiles.items() };
    const reasons = new Map<number, string>();
    for (const p of state.profiles) {
      if (p.status !== 'active') continue;
      const broken = canDeactivateProfile(state, p.id);
      if (broken) reasons.set(p.id, `sec.error.${broken}`);
    }
    return reasons;
  });

  protected readonly historyKey = signal('');
  protected readonly profileOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('profiles.history.allProfiles') },
    ...this.profiles.items().map((p) => ({ value: String(p.id), label: `${p.code} · ${p.name}` })),
  ]);
  protected readonly historyRows = computed(() =>
    this.history.items().map((c) => describeChange(c, c.label || (this.profiles.nameOf(Number(c.key)) ?? c.key), (key) => this.i18n.t(key))),
  );

  ngOnInit(): void {
    this.profiles.load();
    this.users.load();
    this.history.init('profile');
  }

  protected patch(change: Partial<ProfileFilters>): void {
    this.draft.update((d) => ({ ...d, ...change }));
  }
  protected apply(): void {
    this.profiles.setFilters(this.draft());
  }
  protected clear(): void {
    this.draft.set({ ...EMPTY_PROFILE_FILTERS });
    this.profiles.clearFilters();
  }
  protected retry(): void {
    this.profiles.load(true);
    this.users.load(true);
  }

  protected setHistoryKey(key: string): void {
    this.historyKey.set(key);
    this.history.setKey(key);
  }

  protected screenCount(p: Profile): number {
    return p.options.filter((o) => !o.startsWith('cap.')).length;
  }

  protected activeMembers(p: Profile): number {
    return this.users.items().filter((u) => u.profile === p.id && u.status === 'active').length;
  }

  protected openForm(profile: Profile | null): void {
    const ref = this.modal.open<ProfileFormDialog, Profile, ProfileFormData>(ProfileFormDialog, {
      data: { profile },
      width: 'min(900px, 100%)',
    });
    ref.closed.subscribe((saved) => saved && this.history.load());
  }

  /** Activa o inactiva con confirmación; inactivar avisa a cuántas personas afecta (siguen asignadas sin acceso). */
  protected async toggle(p: Profile): Promise<void> {
    const deactivating = p.status === 'active';
    const reason = deactivating ? this.blocked().get(p.id) : undefined;
    if (reason) return void this.toast.info(this.i18n.t(reason));
    const kind = deactivating ? 'deactivate' : 'activate';
    const ok = await this.modal.confirm({
      title: this.i18n.t(`profiles.confirm.${kind}.title`, { name: p.name }),
      message: this.i18n.t(`profiles.confirm.${kind}.message`, { n: this.activeMembers(p) }),
      confirmLabel: this.i18n.t(deactivating ? 'profiles.deactivate' : 'profiles.activate'),
      cancelLabel: this.i18n.t('common.cancel'),
      tone: deactivating ? 'danger' : 'primary',
    });
    if (!ok) return;
    this.profiles.setStatus(p.id, deactivating ? 'inactive' : 'active').subscribe({
      next: () => {
        this.toast.success(this.i18n.t(deactivating ? 'profiles.toast.deactivated' : 'profiles.toast.activated'));
        this.history.load();
      },
      error: (err: unknown) => this.toast.error(this.i18n.t(errorMessageKey(readApiError(err)))),
    });
  }
}
