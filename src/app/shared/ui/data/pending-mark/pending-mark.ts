import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ChangeRequest } from '@core/api/change-requests.api';
import { TPipe } from '@core/i18n';

// Origen: specs/003-canales-productos/spec.md (FR-010, FR-014) · tasks.md (T015, T032)

let nextId = 0;

/**
 * Marca «Cambio pendiente» de un elemento (canal, producto, combinación…) que tiene una solicitud pendiente. **Sin enlace**: al pasar el cursor o enfocarla
 * con el teclado muestra el número de solicitud, quién la pidió y la fecha (ya con el formato del portal); Escape la cierra.
 *   <ui-pending-mark [request]="pendingOf(row)" />
 */
@Component({
  selector: 'ui-pending-mark',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pending-mark.html',
  styleUrl: './pending-mark.scss',
})
export class UiPendingMark {
  readonly request = input.required<ChangeRequest>();

  protected readonly open = signal(false);
  protected readonly detailId = `ui-pending-mark-${++nextId}`;

  protected show(): void {
    this.open.set(true);
  }

  protected hide(): void {
    this.open.set(false);
  }
}
