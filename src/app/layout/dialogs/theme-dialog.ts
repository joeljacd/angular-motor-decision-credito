import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogRef } from '@angular/cdk/dialog';
import { I18nService } from '@core/i18n';
import { ThemeMode, ThemePreset, ThemeService } from '@core/theme';
import { UiButton, UiFormField, UiModalFrame, UiSegmented } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-014) · tasks.md (T024)

/** Panel de apariencia: modo, tema (preset) y color de acento. Todo es reactivo y se guarda por usuario/navegador. */
@Component({
  selector: 'app-theme-dialog',
  imports: [FormsModule, UiModalFrame, UiButton, UiSegmented, UiFormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './theme-dialog.scss',
  templateUrl: './theme-dialog.html',
})
export class ThemeDialog {
  protected readonly theme = inject(ThemeService);
  protected readonly i18n = inject(I18nService);
  protected readonly ref = inject(DialogRef);

  protected readonly modes = computed<{ value: ThemeMode; label: string }[]>(() => [
    { value: 'light', label: this.i18n.t('theme.mode.light') },
    { value: 'dark', label: this.i18n.t('theme.mode.dark') },
    { value: 'system', label: this.i18n.t('theme.mode.system') },
  ]);

  protected readonly currentAccent = computed(() => this.theme.preset()[this.theme.resolvedMode()]['--color-accent']);

  protected swatch(preset: ThemePreset, token: `--${string}`): string {
    return preset[this.theme.resolvedMode()][token];
  }
}
