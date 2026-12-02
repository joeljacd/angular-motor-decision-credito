import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { ChangeRequest } from '@core/api/change-requests.api';
import { MasterCode } from '@core/api/channels-products.api';
import { AuthService } from '@core/auth';
import { I18nService, TPipe } from '@core/i18n';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ChannelsProductsRequests, MasterKind } from '@core/state/channels-products-requests';
import { ChannelsProductsStore } from '@core/state/channels-products.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { ModalService, ToastService, UiButton, UiCard, UiEmptyState, UiPageHeader, UiTab, UiTableSkeleton, UiTabs } from '@shared/ui';
import { firstValueFrom } from 'rxjs';
import { ChangeConfirmData, ChangeConfirmDialog } from './change-confirm-dialog';
import { ChannelProductMatrix, MatrixToggle } from './channel-product-matrix';
import { MasterCodeFormData, MasterCodeFormDialog } from './master-code-form-dialog';
import { MasterCodeTable } from './master-code-table';

// Origen: specs/003-canales-productos/spec.md (FR-002, FR-003, FR-005, FR-006, FR-009, FR-010, FR-011, FR-012, FR-014) · tasks.md (T018, T021, T022, T031, T037)

type Tab = 'channels' | 'products' | 'matrix';

/**
 * «Maestros → Canales y productos»: tres pestañas —Canales, Productos y Canal–producto— con su total, y los estados de carga, error y vacío.
 * Ver exige la opción `m-channels` (la ruta); pedir cambios exige la capacidad *Solicitar* y la firma disponible, y sin ellas las acciones de cambio
 * quedan deshabilitadas con el motivo. Los cambios son solicitudes: lo vigente no cambia hasta que otra persona las apruebe.
 */
@Component({
  selector: 'app-channels-products-section',
  imports: [TPipe, UiButton, UiCard, UiEmptyState, UiPageHeader, UiTableSkeleton, UiTabs, MasterCodeTable, ChannelProductMatrix],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './channels-products-section.scss',
  templateUrl: './channels-products-section.html',
})
export class ChannelsProductsSection implements OnInit {
  protected readonly lists = inject(ChannelsProductsStore);
  protected readonly requests = inject(ChangeRequestsStore);
  private readonly auth = inject(AuthService);
  private readonly status = inject(SystemStatusStore);
  private readonly i18n = inject(I18nService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  private readonly changes = inject(ChannelsProductsRequests);

  /** Pestaña activa; se conserva mientras la persona usa la pantalla. */
  protected readonly tab = signal<string>('channels' satisfies Tab);

  protected readonly tabs = computed<UiTab[]>(() => [
    { key: 'channels', label: this.i18n.t('cp.tab.channels'), count: this.lists.channels().length },
    { key: 'products', label: this.i18n.t('cp.tab.products'), count: this.lists.products().length },
    { key: 'matrix', label: this.i18n.t('cp.tab.matrix'), count: this.lists.combos().length },
  ]);

  /** Puede pedir cambios: capacidad *Solicitar* y sistema de firma disponible. */
  protected readonly canEdit = computed(() => (this.auth.me()?.canRequest ?? false) && !this.status.keyUnavailable());

  /** Motivo por el que no se puede pedir ningún cambio; `null` si se puede. */
  protected readonly lockReason = computed<string | null>(() => {
    if (!(this.auth.me()?.canRequest ?? false)) return this.i18n.t('cp.blocked.capability');
    return this.status.keyUnavailable() ? this.i18n.t('cp.blocked.key') : null;
  });

  protected readonly pendingChannel = (code: string): ChangeRequest | undefined => this.requests.pendingOf('CHANNEL', code);
  protected readonly pendingProduct = (code: string): ChangeRequest | undefined => this.requests.pendingOf('PRODUCT', code);
  protected readonly pendingCombo = (key: string): ChangeRequest | undefined => this.requests.pendingOf('CHANNEL_PRODUCT', key);

  /** Canal o producto, según la pestaña activa. */
  protected kind(): MasterKind {
    return this.tab() === 'products' ? 'product' : 'channel';
  }

  /** Versiones de flujo de un elemento de la pestaña activa; `null` si no se conocen. */
  protected readonly versionOf = (code: string): number | null => this.lists.versionsOf(this.kind(), code);

  /** «Solicitar eliminar» solo se ofrece a quien **sin versiones** (como el prototipo); con versiones desconocidas no se sabe, así que no. */
  protected canDelete(entity: MasterCode): boolean {
    return this.versionOf(entity.code) === 0;
  }

  /** Motivo por el que no se puede pedir un cambio sobre esta fila: falta de capacidad, firma o una solicitud pendiente; `null` si se puede. */
  protected rowBlock(entity: MasterCode): string | null {
    if (this.lockReason()) return this.lockReason();
    const pending = this.kind() === 'product' ? this.pendingProduct(entity.code) : this.pendingChannel(entity.code);
    return pending ? this.i18n.t('cp.blocked.pending') : null;
  }

  /** «+ Canal» / «+ Producto»: alta como solicitud. */
  protected openNew(): void {
    this.openForm({ kind: this.kind(), entity: null });
  }

  /** «Editar»: solo el nombre; el código no se edita. */
  protected edit(entity: MasterCode): void {
    this.openForm({ kind: this.kind(), entity });
  }

  /**
   * «Solicitar eliminar»: se muestra como en el prototipo, pero el servicio todavía no permite eliminar canales ni productos. Abre un aviso «en
   * construcción» y **no** crea ninguna solicitud (FR-009).
   */
  protected remove(): void {
    this.modal.open<ChangeConfirmDialog, boolean, ChangeConfirmData>(ChangeConfirmDialog, {
      data: { title: this.i18n.t('cp.delete.title'), body: this.i18n.t('cp.delete.body'), notice: true },
    });
  }

  /** «Solicitar deshabilitar» / «Solicitar habilitar»: confirma el efecto al aprobarse y crea la solicitud. No hay «eliminar» (FR-009). */
  protected async toggle(entity: MasterCode): Promise<void> {
    const enabling = !entity.enabled;
    const prefix = enabling ? 'cp.confirm.enable' : 'cp.confirm.disable';
    const ref = this.modal.open<ChangeConfirmDialog, boolean, ChangeConfirmData>(ChangeConfirmDialog, {
      data: {
        title: this.i18n.t(`${prefix}.title`, { element: `${entity.code} ${entity.name}` }),
        body: this.i18n.t(`${prefix}.body`),
        tone: enabling ? 'info' : 'warning',
      },
    });
    if ((await firstValueFrom(ref.closed, { defaultValue: false })) !== true) return;
    this.changes.setCodeEnabled(this.kind(), entity, enabling).subscribe({ error: (err: unknown) => this.showError(err) });
  }

  /**
   * Una celda de la matriz: confirma el efecto al aprobarse y pide la combinación según su estado (`none` → alta, `off` → habilitar, `on` → deshabilitar).
   * La celda sigue como estaba hasta que se apruebe el cambio.
   */
  protected async toggleCombo({ channel, product, state }: MatrixToggle): Promise<void> {
    const prefix = state === 'on' ? 'cp.confirm.comboDisable' : 'cp.confirm.comboEnable';
    const ref = this.modal.open<ChangeConfirmDialog, boolean, ChangeConfirmData>(ChangeConfirmDialog, {
      data: {
        title: this.i18n.t(`${prefix}.title`, { element: `${channel.code} ${channel.name} / ${product.code} ${product.name}` }),
        body: this.i18n.t(`${prefix}.body`),
        tone: state === 'on' ? 'warning' : 'info',
      },
    });
    if ((await firstValueFrom(ref.closed, { defaultValue: false })) !== true) return;
    this.changes.setCombo(channel, product, state).subscribe({ error: (err: unknown) => this.showError(err) });
  }

  private openForm(data: MasterCodeFormData): void {
    this.modal.open<MasterCodeFormDialog, ChangeRequest, MasterCodeFormData>(MasterCodeFormDialog, { data, width: 'min(480px, 100%)', side: 'right' });
  }

  /** Error del servicio con su texto (por ejemplo «ya hay una solicitud pendiente»), sin el diálogo global. */
  private showError(err: unknown): void {
    this.toast.error(this.i18n.t(errorMessageKey(readApiError(err))));
  }

  ngOnInit(): void {
    this.lists.load();
    this.requests.load();
  }

  protected retry(): void {
    this.lists.load(true);
  }
}
