import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CATALOG_KEYS,
  moduleKeys,
  optionHintKey,
  optionLabelKey,
  PERMISSION_MODULES,
  PermissionModule,
} from '@core/auth/permission-catalog';
import { OptionKey } from '@core/auth/permissions';
import { TPipe } from '@core/i18n';
import { UiAlert, UiCheckbox } from '@shared/ui';

// Origen: specs/002-modulo-seguridad/spec.md (FR-015, Edge Cases) · tasks.md (T027)

/** Todos los módulos del catálogo con sus opciones (pantallas) y acciones como casillas. */
@Component({
  selector: 'app-profile-modules-picker',
  imports: [FormsModule, TPipe, UiCheckbox, UiAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './profile-modules-picker.scss',
  templateUrl: './profile-modules-picker.html',
})
export class ProfileModulesPicker {
  readonly value = model.required<OptionKey[]>();
  readonly disabled = input(false);

  protected readonly modules = PERMISSION_MODULES;
  protected readonly total = CATALOG_KEYS.length;
  protected readonly count = computed(
    () => this.value().filter((k) => CATALOG_KEYS.includes(k)).length,
  );
  protected readonly labelKey = optionLabelKey;
  protected readonly hintKey = optionHintKey;

  protected isOn(key: OptionKey): boolean {
    return this.value().includes(key);
  }

  protected set(key: OptionKey, on: boolean): void {
    this.value.update((list) =>
      on ? (list.includes(key) ? list : [...list, key]) : list.filter((k) => k !== key),
    );
  }

  protected allOn(module: PermissionModule): boolean {
    return moduleKeys(module).every((k) => this.isOn(k));
  }

  protected setModule(module: PermissionModule, on: boolean): void {
    const keys = moduleKeys(module);
    this.value.update((list) =>
      on
        ? [...list, ...keys.filter((k) => !list.includes(k))]
        : list.filter((k) => !keys.includes(k)),
    );
  }

  protected setAll(on: boolean): void {
    this.value.set(on ? [...CATALOG_KEYS] : []);
  }
}
