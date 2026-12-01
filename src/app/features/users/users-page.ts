import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { AuthService } from '@core/auth';
import { User, UserStatus } from '@core/auth/auth.models';
import { I18nService, TPipe } from '@core/i18n';
import { ProfilesStore } from '@core/state/profiles.store';
import { canDeactivateUser } from '@core/state/security-rules';
import { describeChange, SecurityHistoryStore } from '@core/state/security-history.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { UserFilters, UsersStore } from '@core/state/users.store';
import {
  ModalService, ToastService, UiButton, UiCard, UiChangeLog, UiEmptyState, UiFilterBar, UiFormField, UiInput, UiOption, UiPageHeader,
  UiPagination, UiSelect, UiStat, UiStatStrip, UiTab, UiTableSkeleton, UiTabs,
} from '@shared/ui';
import { AddUserDialog } from './add-user-dialog';
import { EditUserData, EditUserDialog } from './edit-user-dialog';
import { UsersTable } from './users-table';

// Origen: specs/002-modulo-seguridad/spec.md (FR-003, FR-004, FR-006, FR-007, FR-013, FR-016) · tasks.md (T018, T023, T040)

const STATUSES: UserStatus[] = ['pending', 'active', 'inactive'];

/**
 * «Usuarios»: crear (pre-alta) y editar personas con su estado, más la pestaña «Historial».
 * Ver depende de la opción de pantalla `users`; cambiar, de `cap.security.admin` (FR-006).
 */
@Component({
  selector: 'app-users-page',
  imports: [
    FormsModule, TPipe, UiPageHeader, UiButton, UiStatStrip, UiFilterBar, UiFormField, UiInput, UiSelect, UiCard, UiEmptyState, UiPagination,
    UiTableSkeleton, UiTabs, UiChangeLog, UsersTable,
  ],
  providers: [SecurityHistoryStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './users-page.scss',
  templateUrl: './users-page.html',
})
export class UsersPage implements OnInit {
  protected readonly users = inject(UsersStore);
  protected readonly profiles = inject(ProfilesStore);
  protected readonly history = inject(SecurityHistoryStore);
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  protected readonly locked = inject(SystemStatusStore).keyUnavailable;

  protected readonly me = computed(() => this.auth.me()?.id);
  protected readonly canAdmin = computed(() => this.auth.me()?.canAdminSecurity ?? false);

  protected readonly tab = signal('users');
  protected readonly tabs = computed<UiTab[]>(() => [
    { key: 'users', label: this.i18n.t('sec.tab.users') },
    { key: 'history', label: this.i18n.t('sec.tab.history') },
  ]);

  protected readonly draft = signal<UserFilters>({ ...this.users.filters() });
  protected readonly sizeOptions: UiOption<number>[] = [5, 10, 20, 50].map((n) => ({ value: n, label: String(n) }));
  protected readonly statusOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('common.all') },
    ...STATUSES.map((s) => ({ value: s, label: this.i18n.t(`user.status.${s}`) })),
  ]);
  protected readonly profileOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('users.filter.allProfiles') },
    { value: 'none', label: this.i18n.t('users.noProfile') },
    ...this.profiles.items().map((p) => ({ value: String(p.id), label: p.name })),
  ]);
  protected readonly stats = computed<UiStat[]>(() => {
    const c = this.users.counts();
    return [
      { label: this.i18n.t('users.stat.total'), value: c.total },
      { label: this.i18n.t('users.stat.pending'), value: c.pending, color: 'var(--color-warning-fg)' },
      { label: this.i18n.t('users.stat.active'), value: c.active, color: 'var(--color-success)' },
      { label: this.i18n.t('users.stat.inactive'), value: c.inactive, color: 'var(--color-neutral-700)' },
    ];
  });

  /** Motivo (clave de texto) por persona que no se puede inactivar: uno mismo o el último administrador. */
  protected readonly blocked = computed(() => {
    const state = { users: this.users.items(), profiles: this.profiles.items() };
    const me = this.me();
    const reasons = new Map<string, string>();
    for (const u of state.users) {
      if (u.status === 'inactive') continue;
      const broken = canDeactivateUser(state, u.username, me);
      if (broken) reasons.set(u.username, `sec.error.${broken}`);
    }
    return reasons;
  });

  protected readonly historyKey = signal('');
  protected readonly personOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('users.history.allPeople') },
    ...this.users.items().map((u) => ({ value: u.username, label: `${u.name} (${u.username})` })),
  ]);
  protected readonly historyRows = computed(() =>
    this.history.items().map((c) => describeChange(c, c.label || this.users.nameOf(c.key), (key) => this.i18n.t(key))),
  );

  ngOnInit(): void {
    this.users.load();
    this.profiles.load();
    this.history.init('user');
  }

  protected patch(change: Partial<UserFilters>): void {
    this.draft.update((d) => ({ ...d, ...change }));
  }
  protected apply(): void {
    this.users.setFilters(this.draft());
  }
  protected clear(): void {
    this.draft.set({ q: '', profile: '', status: '' });
    this.users.clearFilters();
  }
  protected retry(): void {
    this.users.load(true);
    this.profiles.load(true);
  }

  protected setHistoryKey(key: string): void {
    this.historyKey.set(key);
    this.history.setKey(key);
  }

  protected add(): void {
    const ref = this.modal.open<AddUserDialog, User>(AddUserDialog, { width: 'min(560px, 100%)' });
    ref.closed.subscribe((created) => created && this.history.load());
  }

  protected edit(user: User): void {
    const data: EditUserData = { user, profileName: this.profiles.nameOf(user.profile), blockedReason: this.blocked().get(user.username) ?? null };
    const ref = this.modal.open<EditUserDialog, User, EditUserData>(EditUserDialog, { data, width: 'min(560px, 100%)' });
    ref.closed.subscribe((saved) => saved && this.history.load());
  }

  /** Inactivar o reactivar con confirmación; la regla se anticipa y el servicio decide. */
  protected async toggle(user: User): Promise<void> {
    const deactivating = user.status !== 'inactive';
    const reason = deactivating ? this.blocked().get(user.username) : undefined;
    if (reason) return void this.toast.info(this.i18n.t(reason));
    const kind = deactivating ? 'deactivate' : 'activate';
    const ok = await this.modal.confirm({
      title: this.i18n.t(`users.confirm.${kind}.title`, { name: user.name }),
      message: this.i18n.t(`users.confirm.${kind}.message`),
      confirmLabel: this.i18n.t(deactivating ? 'users.deactivate' : 'users.activate'),
      cancelLabel: this.i18n.t('common.cancel'),
      tone: deactivating ? 'danger' : 'primary',
    });
    if (!ok) return;
    this.users.setStatus(user.username, deactivating ? 'inactive' : 'active').subscribe({
      next: () => {
        this.toast.success(this.i18n.t(deactivating ? 'users.toast.deactivated' : 'users.toast.activated'));
        this.history.load();
      },
      error: (err: unknown) => this.toast.error(this.i18n.t(errorMessageKey(readApiError(err)))),
    });
  }
}
