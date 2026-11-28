import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TPipe } from '@core/i18n';
import { UiCard, UiProgressBar } from '@shared/ui';

// Origen: specs/001-login/spec.md (FR-014) · tasks.md (T002, T004)

/** Pantalla de transición tras autenticar: muestra los pasos de preparación mientras se cargan datos. */
@Component({
  selector: 'app-boot-overlay',
  imports: [UiCard, UiProgressBar, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './boot-overlay.scss',
  templateUrl: './boot-overlay.html',
})
export class BootOverlay {
  readonly step = input.required<string>();
}
