import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActionUsage } from '@core/api/actions.api';
import { TPipe } from '@core/i18n';
import { UiButton, UiModalFrame } from '@shared/ui';

// Origen: specs/004-acciones/spec.md (FR-008, FR-013) · tasks.md (T016)

export interface ActionUsageData {
  /** `blocked`: la acción está en uso, solo informa. `confirm`: sin uso, pide confirmar la solicitud de desactivación. */
  mode: 'blocked' | 'confirm';
  code: string;
  name: string;
  /** Dónde se usa (consulta de uso). */
  usage?: ActionUsage[];
  /** Solo los códigos de política, cuando el servicio rechazó la solicitud con `BA-CRE-4302` (no trae el detalle de la versión). */
  policies?: string[];
}

/**
 * Antes de pedir desactivar una acción. Modo **aviso**: «No se puede desactivar X» con la lista de políticas donde se usa (política, resultado, canal,
 * producto y versión), dentro de un cuadro con desplazamiento, y «Entendido». Modo **confirmación**: «¿Solicitar desactivar X?», con el efecto al aprobarse;
 * devuelve `true` solo si se confirma (cancelar y Escape no devuelven nada; el foco empieza en «Cancelar»).
 */
@Component({
  selector: 'app-action-usage-dialog',
  imports: [TPipe, UiModalFrame, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './action-usage-dialog.scss',
  templateUrl: './action-usage-dialog.html',
})
export class ActionUsageDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<ActionUsageData>(DIALOG_DATA);

  /** Cuántas políticas se usan (el detalle de la consulta, o los códigos del rechazo); 0 si no se sabe. */
  protected readonly count = this.data.usage?.length ?? this.data.policies?.length ?? 0;
}
