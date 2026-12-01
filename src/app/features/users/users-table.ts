import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Profile, User, UserStatus } from '@core/auth/auth.models';
import { initials } from '@core/auth/me';
import { TPipe } from '@core/i18n';
import { Tone } from '@core/util/tone';
import { UiAvatar, UiButton, UiTag } from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-002, FR-004, FR-006, FR-013) · tasks.md (T017)

const STATUS_TONE: Record<UserStatus, Tone> = {
  pending: 'warning',
  active: 'success',
  inactive: 'neutral',
};

/** Filas de «Usuarios»: estado traducido con su color y acciones solo para quien administra seguridad. */
@Component({
  selector: 'app-users-table',
  imports: [TPipe, UiAvatar, UiButton, UiTag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './users-table.scss',
  templateUrl: './users-table.html',
})
export class UsersTable {
  readonly users = input.required<User[]>();
  readonly profiles = input<Profile[]>([]);
  /** Usuario de red de la sesión (para marcar «Tú»). */
  readonly me = input<string | undefined>(undefined);
  /** Muestra la columna de acciones (`cap.security.admin`). */
  readonly canAdmin = input(false);
  /** Edición bloqueada (p. ej. llave no disponible). */
  readonly locked = input(false);
  /** Motivo (clave de texto) por el que no se puede inactivar a una persona. */
  readonly blocked = input<ReadonlyMap<string, string>>(new Map());

  readonly edit = output<User>();
  readonly toggleStatus = output<User>();

  protected readonly initials = initials;
  private readonly byId = computed(() => new Map(this.profiles().map((p) => [p.id, p])));

  protected profileOf(id: number | null): Profile | undefined {
    return id === null ? undefined : this.byId().get(id);
  }

  protected statusTone(status: UserStatus): Tone {
    return STATUS_TONE[status];
  }
}
