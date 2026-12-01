import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ENGINE_ROLES, EngineRole } from '@core/auth/auth.models';
import { TPipe } from '@core/i18n';
import { UiCheckbox } from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-012) · tasks.md (T028)

/** Capa de roles del motor del perfil: solicitar, aprobar y auditar. */
@Component({
  selector: 'app-profile-roles-picker',
  imports: [FormsModule, TPipe, UiCheckbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './profile-roles-picker.scss',
  templateUrl: './profile-roles-picker.html',
})
export class ProfileRolesPicker {
  readonly value = model.required<EngineRole[]>();
  readonly disabled = input(false);
  /** Quitar «aprobar» dejaría al motor sin ningún perfil activo con ese rol (FR-012). */
  readonly lockApprove = input(false);

  protected readonly roles = ENGINE_ROLES;

  protected isOn(role: EngineRole): boolean {
    return this.value().includes(role);
  }

  protected isLocked(role: EngineRole): boolean {
    return role === 'approve' && this.lockApprove() && this.isOn('approve');
  }

  protected set(role: EngineRole, on: boolean): void {
    if (!on && this.isLocked(role)) return;
    this.value.update((list) =>
      on
        ? list.includes(role)
          ? list
          : ENGINE_ROLES.filter((r) => r === role || list.includes(r))
        : list.filter((r) => r !== role),
    );
  }
}
