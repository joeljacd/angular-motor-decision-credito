import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '@core/i18n';
import { UiButton, UiModalFrame } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-009, FR-011, FR-014) · tasks.md (T020, T031)

export interface ChangeConfirmData {
  /** Pregunta, por ejemplo «¿Solicitar deshabilitar 1 Solicitudes Web?». */
  title: string;
  /** Efecto al aprobarse. */
  body: string;
  /** `warning` pinta la confirmación como acción delicada (deshabilitar). */
  tone?: 'warning' | 'info';
  /** Modo aviso: solo informa (un botón «Cerrar»), sin «Confirmar» ni la nota de que el cambio no rige. Se usa para «en construcción». */
  notice?: boolean;
}

/**
 * Confirmación antes de crear una solicitud de habilitar o deshabilitar: explica qué pasa **al aprobarse**. Devuelve `true` solo si se confirma
 * (cancelar y Escape no devuelven nada). El foco empieza en «Cancelar» para que Enter no confirme por descuido.
 */
@Component({
  selector: 'app-change-confirm-dialog',
  imports: [TPipe, UiModalFrame, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './change-confirm-dialog.scss',
  templateUrl: './change-confirm-dialog.html',
})
export class ChangeConfirmDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<ChangeConfirmData>(DIALOG_DATA);
}
