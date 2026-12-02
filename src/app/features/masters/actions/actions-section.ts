import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { ActionMaster } from '@core/api/actions.api';
import { errorMessageKey, IN_USE, readApiError } from '@core/api/api-error';
import { ChangeRequest } from '@core/api/change-requests.api';
import { AuthService } from '@core/auth';
import { I18nService, TPipe } from '@core/i18n';
import { ActionsRequests } from '@core/state/actions-requests';
import { ActionsStore } from '@core/state/actions.store';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { ModalService, ToastService, UiButton, UiCard, UiEmptyState, UiPageHeader, UiTableSkeleton } from '@shared/ui';
import { firstValueFrom } from 'rxjs';
import { ActionFormData, ActionFormDialog } from './action-form-dialog';
import { ActionTable } from './action-table';
import { ActionUsageData, ActionUsageDialog } from './action-usage-dialog';

// Origen: specs/004-acciones/spec.md (FR-001, FR-004, FR-006, FR-007, FR-008, FR-009, FR-010, FR-013, FR-014) · tasks.md (T012, T015, T017)

/**
 * «Maestros → Acciones»: la tabla de acciones con sus estados de carga, error y vacío. Ver exige la opción de Maestros (la ruta); pedir cambios exige la
 * capacidad *Solicitar* y la firma disponible, y sin ellas «+ Acción», «Editar» y «Desactivar» quedan deshabilitados con el motivo. Los cambios son
 * solicitudes: lo vigente no cambia hasta que otra persona las apruebe. «Desactivar» consulta antes dónde se usa la acción (FR-008).
 */
@Component({
  selector: 'app-actions-section',
  imports: [TPipe, UiButton, UiCard, UiEmptyState, UiPageHeader, UiTableSkeleton, ActionTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './actions-section.scss',
  templateUrl: './actions-section.html',
})
export class ActionsSection implements OnInit {
  protected readonly lists = inject(ActionsStore);
  protected readonly requests = inject(ChangeRequestsStore);
  private readonly auth = inject(AuthService);
  private readonly status = inject(SystemStatusStore);
  private readonly i18n = inject(I18nService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly changes = inject(ActionsRequests);

  /** Puede pedir cambios: capacidad *Solicitar* y sistema de firma disponible. */
  protected readonly canEdit = computed(() => (this.auth.me()?.canRequest ?? false) && !this.status.keyUnavailable());

  /** Motivo por el que no se puede pedir ningún cambio; `null` si se puede. */
  protected readonly lockReason = computed<string | null>(() => {
    if (!(this.auth.me()?.canRequest ?? false)) return this.i18n.t('act.blocked.capability');
    return this.status.keyUnavailable() ? this.i18n.t('act.blocked.key') : null;
  });

  protected readonly pendingOf = (code: string): ChangeRequest | undefined => this.requests.pendingOf('ACTION', code);

  /** Motivo por el que no se puede pedir un cambio sobre esta fila: falta de capacidad, firma o una solicitud pendiente; `null` si se puede. */
  protected rowBlock(action: ActionMaster): string | null {
    if (this.lockReason()) return this.lockReason();
    return this.pendingOf(action.code) ? this.i18n.t('act.blocked.pending') : null;
  }

  ngOnInit(): void {
    this.lists.load();
    this.requests.load();
  }

  protected retry(): void {
    this.lists.load(true);
  }

  /** «+ Acción»: alta como solicitud. */
  protected openNew(): void {
    this.openForm({ action: null });
  }

  /** «Editar»: nombre, severidad, color, «Detiene» y «Activa»; el código no se edita. */
  protected edit(action: ActionMaster): void {
    this.openForm({ action });
  }

  /**
   * «Desactivar»: consulta dónde se usa la acción. Con uso muestra la lista y no crea nada; sin uso confirma y crea la solicitud (`DISABLE`). Si la consulta
   * falla avisa y no crea nada. Si el servicio igual rechaza por uso (`BA-CRE-4302`), muestra el mismo aviso con sus políticas.
   */
  protected async deactivate(action: ActionMaster): Promise<void> {
    let usage;
    try {
      usage = await firstValueFrom(this.changes.usageOf(action.code));
    } catch {
      return void this.toast.error(this.i18n.t('act.usage.error'));
    }
    if (usage.length) return void this.showUsage({ mode: 'blocked', code: action.code, name: action.name, usage });
    const ref = this.modal.open<ActionUsageDialog, boolean, ActionUsageData>(ActionUsageDialog, {
      data: { mode: 'confirm', code: action.code, name: action.name, usage },
    });
    if ((await firstValueFrom(ref.closed, { defaultValue: false })) !== true) return;
    this.changes.disableAction(action).subscribe({ error: (err: unknown) => this.showError(action, err) });
  }

  private openForm(data: ActionFormData): void {
    this.modal.open<ActionFormDialog, ChangeRequest, ActionFormData>(ActionFormDialog, { data, width: 'min(480px, 100%)', side: 'right' });
  }

  private showUsage(data: ActionUsageData): void {
    this.modal.open<ActionUsageDialog, boolean, ActionUsageData>(ActionUsageDialog, { data });
  }

  /** Error del servicio con su texto (por ejemplo «ya hay una solicitud pendiente»), sin el diálogo global; el rechazo por uso muestra la lista. */
  private showError(action: ActionMaster, err: unknown): void {
    const info = readApiError(err);
    if (info.code === IN_USE) return this.showUsage({ mode: 'blocked', code: action.code, name: action.name, policies: info.policies });
    this.toast.error(this.i18n.t(errorMessageKey(info)));
  }
}
