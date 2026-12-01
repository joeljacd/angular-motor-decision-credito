import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Profile, User } from '@core/auth/auth.models';
import { TPipe } from '@core/i18n';
import { NEW_PROFILE_ID } from '@core/state/security-rules';
import { normalizeText } from '@core/state/users.store';
import { UiCheckbox, UiFormField, UiInput, UiTag } from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-015) · tasks.md (T029)

/** Personas del portal con una casilla para asignarlas a este perfil (un solo perfil por persona). */
@Component({
  selector: 'app-profile-members-picker',
  imports: [FormsModule, TPipe, UiCheckbox, UiFormField, UiInput, UiTag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './profile-members-picker.scss',
  templateUrl: './profile-members-picker.html',
})
export class ProfileMembersPicker {
  /** Usuarios de red marcados. */
  readonly value = model.required<string[]>();
  readonly users = input.required<User[]>();
  readonly profiles = input<Profile[]>([]);
  /** Perfil que se edita (`NEW_PROFILE_ID` si es nuevo). */
  readonly profileId = input(NEW_PROFILE_ID);
  /** Personas cuya casilla no se puede cambiar, con su motivo (clave de texto). */
  readonly locked = input<ReadonlyMap<string, string>>(new Map());
  readonly me = input<string | undefined>(undefined);
  readonly disabled = input(false);

  protected readonly search = signal('');
  protected readonly count = computed(() => this.value().length);
  private readonly names = computed(() => new Map(this.profiles().map((p) => [p.id, p.name])));
  protected readonly visible = computed(() => {
    const q = normalizeText(this.search().trim());
    return [...this.users()]
      .filter(
        (u) => !q || normalizeText(u.username).includes(q) || normalizeText(u.name).includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });

  protected isOn(username: string): boolean {
    return this.value().includes(username);
  }

  /** Nombre del otro perfil que hoy tiene la persona (null si no tiene o es este). */
  protected otherProfile(user: User): string | null {
    return user.profile === null || user.profile === this.profileId()
      ? null
      : (this.names().get(user.profile) ?? null);
  }

  protected set(username: string, on: boolean): void {
    if (this.locked().has(username)) return;
    this.value.update((list) =>
      on
        ? list.includes(username)
          ? list
          : [...list, username]
        : list.filter((m) => m !== username),
    );
  }
}
